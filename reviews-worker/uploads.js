/* Owner photo + video uploads (reusable module).
   The owner logs in with a one-tap link emailed to their verified address (no password),
   uploads photos/videos from their phone, and they appear in a public gallery.
   Bindings: MEDIA (R2 bucket), REVIEWS (KV, shared with the reviews module; keys are prefixed "up:"/"lg:"/"ses:").
   Vars/secrets: OWNER_EMAIL, SITE_NAME, LANGS ("en" or "ro,en"), optional ALLOW_ORIGIN, HOME_URL, GALLERY_URL.
   Usage from worker.js:  const r = await handleUploads(request, env, url, mail); if (r) return r;
   where mail(env, to, subject, text, html) sends an email to the owner. */

const MAX_PHOTO = 12 * 1024 * 1024;     // after the phone has shrunk it (normally ~300 KB)
const MAX_VIDEO = 60 * 1024 * 1024;     // about 30 s of phone video
const MAX_ITEMS = 300;
const TYPES = { "image/jpeg": "p", "image/png": "p", "image/webp": "p", "video/mp4": "v", "video/quicktime": "v", "video/webm": "v" };

const T = {
  en: { subject: s => `Your login link for ${s}`, intro: "Tap the button to log in and add photos and videos to your website. The link works once and for 15 minutes.", btn: "Log in", ignore: "If you did not ask for this, ignore this email. Nothing happens.", q: "Log in to add photos and videos?", yes: "Yes, log me in", gone: "This link has already been used or has expired. Go back and ask for a new one.", back: "Back" },
  ro: { subject: s => `Linkul tău de autentificare pentru ${s}`, intro: "Apasă butonul ca să intri și să adaugi poze și videoclipuri pe site. Linkul merge o singură dată, 15 minute.", btn: "Intră în cont", ignore: "Dacă nu ai cerut tu asta, ignoră emailul. Nu se întâmplă nimic.", q: "Intri în cont ca să adaugi poze și videoclipuri?", yes: "Da, intră", gone: "Linkul a fost deja folosit sau a expirat. Întoarce-te și cere unul nou.", back: "Înapoi" }
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const hex = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map(b => b.toString(16).padStart(2, "0")).join(""); };
const same = (a, b) => { a = String(a); b = String(b); if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };
const langs = env => (env.LANGS || "en").split(",").map(x => x.trim()).filter(x => T[x]);
const clampInt = (v, lo, hi) => { v = parseInt(v, 10); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : 0; };

function cors(env) { return env.ALLOW_ORIGIN ? { "access-control-allow-origin": env.ALLOW_ORIGIN, vary: "Origin" } : {}; }
const jres = (env, o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store", ...cors(env), ...h } });
const hres = (b, s = 200, h = {}) => new Response(b, { status: s, headers: { "content-type": "text/html;charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", ...h } });

function page(env, body) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(env.SITE_NAME || "Login")}</title><style>body{margin:0;font:19px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f1f5f7;color:#12212b;padding:20px}main{max-width:520px;margin:30px auto;background:#fff;border-radius:22px;padding:26px;box-shadow:0 10px 30px #12212b22}h1{font-size:1.4rem;margin:0 0 14px}button,a.b{display:block;width:100%;text-align:center;box-sizing:border-box;font:700 1.1rem system-ui;padding:16px;border-radius:40px;border:0;margin-top:12px;text-decoration:none;cursor:pointer;background:#12212b;color:#fff}a.n{background:#fff;color:#12212b;box-shadow:inset 0 0 0 2px #cfd8dc}</style></head><body><main>${body}</main></body></html>`;
}

const getCookie = (req, name) => { const m = (req.headers.get("cookie") || "").split(/;\s*/).find(c => c.startsWith(name + "=")); return m ? m.slice(name.length + 1) : ""; };
async function authed(request, env) {
  const sid = getCookie(request, "sd_owner").replace(/[^a-f0-9]/g, "");
  return sid.length === 40 && !!(await env.REVIEWS.get("ses:" + sid));
}
const sameOrigin = (request, url, env) => { const o = request.headers.get("origin"); return !o || o === url.origin || o === env.ALLOW_ORIGIN; };
const loadList = async env => (await env.REVIEWS.get("up:list", "json")) || [];
const saveList = (env, l) => env.REVIEWS.put("up:list", JSON.stringify(l));

function publicItem(it, origin) {
  return { id: it.id, kind: it.k === "v" ? "video" : "photo", caption: it.cap || "", date: it.d, w: it.w || 0, h: it.h || 0, url: `${origin}/m/${it.id}`, poster: it.hp ? `${origin}/m/${it.id}p` : "" };
}

async function serveMedia(request, env, key, ct) {
  const rangeH = request.headers.get("range");
  const head = await env.MEDIA.head(key);
  if (!head) return new Response("Not found", { status: 404 });
  const size = head.size;
  const h = { "content-type": ct || head.httpMetadata?.contentType || "application/octet-stream", "accept-ranges": "bytes", "cache-control": "public, max-age=31536000, immutable", etag: head.httpEtag, ...(env.ALLOW_ORIGIN ? { "access-control-allow-origin": "*" } : {}) };
  const m = rangeH && /^bytes=(\d*)-(\d*)$/.exec(rangeH);
  if (m && (m[1] || m[2])) {
    let start, end;
    if (m[1] === "") { start = Math.max(0, size - parseInt(m[2], 10)); end = size - 1; }
    else { start = parseInt(m[1], 10); end = m[2] ? Math.min(parseInt(m[2], 10), size - 1) : size - 1; }
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
    const o = await env.MEDIA.get(key, { range: { offset: start, length: end - start + 1 } });
    return new Response(o.body, { status: 206, headers: { ...h, "content-range": `bytes ${start}-${end}/${size}`, "content-length": String(end - start + 1) } });
  }
  if (request.method === "HEAD") return new Response(null, { headers: { ...h, "content-length": String(size) } });
  const o = await env.MEDIA.get(key);
  return new Response(o.body, { headers: { ...h, "content-length": String(size) } });
}

async function login(request, env, url, mail) {
  if (!sameOrigin(request, url, env)) return jres(env, { ok: false }, 403);
  let d; try { d = await request.json(); } catch { return jres(env, { ok: false }, 400); }
  const email = String(d.email || "").trim().toLowerCase();
  if (!/^[^@\s]{1,64}@[^@\s]{1,255}$/.test(email)) return jres(env, { ok: false, error: "email" }, 400);
  const ip = request.headers.get("cf-connecting-ip") || "x";
  if (await env.REVIEWS.get("lg:rl:" + ip)) return jres(env, { ok: false, error: "slow" }, 429);
  await env.REVIEWS.put("lg:rl:" + ip, "1", { expirationTtl: 60 });
  // Same answer whether or not the address matches, so nobody can probe which address is the owner's.
  const owner = String(env.UPLOAD_OWNER_EMAIL || env.OWNER_EMAIL || "").trim().toLowerCase();   // UPLOAD_OWNER_EMAIL lets us test on Ade's address first
  if (email === owner) {
    const t = hex(20);
    await env.REVIEWS.put("lg:" + t, "1", { expirationTtl: 900 });
    const link = `${url.origin}/api/owner/verify?t=${t}`, L = langs(env);
    const text = `${L.map(l => T[l].intro).join("\n")}\n\n${L.map(l => T[l].btn + ": " + link).join("\n")}\n\n${L.map(l => T[l].ignore).join("\n")}\n`;
    const html = `<div style="font:18px/1.5 system-ui,Arial,sans-serif;color:#12212b;max-width:520px">${L.map(l => `<p>${esc(T[l].intro)}</p>`).join("")}<p style="margin:22px 0"><a href="${link}" style="display:block;text-align:center;background:#12212b;color:#fff;font-weight:bold;font-size:20px;padding:18px;border-radius:40px;text-decoration:none">${esc(T[L[0]].btn)}</a></p><p style="color:#55636c;font-size:15px">${L.map(l => esc(T[l].ignore)).join("<br>")}</p></div>`;
    try { await mail(env, owner, T[L[0]].subject(env.SITE_NAME || "your website"), text, html); }
    catch (e) { await env.REVIEWS.delete("lg:" + t); return jres(env, { ok: false, error: "mail" }, 502); }
  }
  return jres(env, { ok: true });
}

async function verify(request, env, url) {
  const L = langs(env), tt = T[L[0]];
  const f = request.method === "POST" ? await request.formData() : url.searchParams;
  const t = String(f.get("t") || "").replace(/[^a-f0-9]/g, "");
  const ok = t.length === 40 && await env.REVIEWS.get("lg:" + t);
  if (!ok) return hres(page(env, `<h1>${L.map(l => esc(T[l].gone)).join("<br>")}</h1><a class="b n" href="/owner">${esc(tt.back)}</a>`), 404);
  if (request.method !== "POST")   // a GET only shows a button, so email scanners cannot use up the link
    return hres(page(env, `<h1>${L.map(l => esc(T[l].q)).join("<br>")}</h1><form method="post"><input type="hidden" name="t" value="${t}"><button>${L.map(l => esc(T[l].yes)).join(" / ")}</button></form>`));
  await env.REVIEWS.delete("lg:" + t);
  const sid = hex(20);
  await env.REVIEWS.put("ses:" + sid, "1", { expirationTtl: 60 * 60 * 24 * 30 });
  return new Response(null, { status: 303, headers: { location: "/owner", "set-cookie": `sd_owner=${sid}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`, "cache-control": "no-store" } });
}

async function upload(request, env, url) {
  if (!sameOrigin(request, url, env) || request.headers.get("x-sd") !== "1") return jres(env, { ok: false }, 403);
  if (!(await authed(request, env))) return jres(env, { ok: false, error: "login" }, 401);
  const ct = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  const kind = TYPES[ct];
  if (!kind) return jres(env, { ok: false, error: "type" }, 415);
  const len = parseInt(request.headers.get("content-length") || "0", 10);
  if (!len) return jres(env, { ok: false, error: "empty" }, 411);
  if (len > (kind === "v" ? MAX_VIDEO : MAX_PHOTO)) return jres(env, { ok: false, error: "big" }, 413);
  const list = await loadList(env);
  if (list.length >= MAX_ITEMS) return jres(env, { ok: false, error: "full" }, 409);
  const id = hex(8);
  await env.MEDIA.put("m/" + id, request.body, { httpMetadata: { contentType: ct } });
  const cap = String(url.searchParams.get("cap") || "").trim().slice(0, 200);
  const it = { id, k: kind, ct, cap, d: new Date().toISOString(), w: clampInt(url.searchParams.get("w"), 0, 10000), h: clampInt(url.searchParams.get("h"), 0, 10000), hp: false };
  const fresh = await loadList(env);
  fresh.unshift(it);
  await saveList(env, fresh);
  return jres(env, { ok: true, item: publicItem(it, url.origin) });
}

async function poster(request, env, url) {
  if (!sameOrigin(request, url, env) || request.headers.get("x-sd") !== "1") return jres(env, { ok: false }, 403);
  if (!(await authed(request, env))) return jres(env, { ok: false, error: "login" }, 401);
  const id = String(url.searchParams.get("id") || "").replace(/[^a-f0-9]/g, "");
  const len = parseInt(request.headers.get("content-length") || "0", 10);
  if (!len || len > 2 * 1024 * 1024) return jres(env, { ok: false, error: "big" }, 413);
  const list = await loadList(env), it = list.find(x => x.id === id);
  if (!it || it.k !== "v") return jres(env, { ok: false }, 404);
  await env.MEDIA.put("m/" + id + "p", request.body, { httpMetadata: { contentType: "image/jpeg" } });
  it.hp = true;
  await saveList(env, list);
  return jres(env, { ok: true, item: publicItem(it, url.origin) });
}

async function del(request, env, url) {
  if (!sameOrigin(request, url, env) || request.headers.get("x-sd") !== "1") return jres(env, { ok: false }, 403);
  if (!(await authed(request, env))) return jres(env, { ok: false, error: "login" }, 401);
  let d; try { d = await request.json(); } catch { return jres(env, { ok: false }, 400); }
  const id = String(d.id || "").replace(/[^a-f0-9]/g, "");
  const list = await loadList(env), it = list.find(x => x.id === id);
  if (!it) return jres(env, { ok: false }, 404);
  await saveList(env, list.filter(x => x.id !== id));
  await env.MEDIA.delete(["m/" + id, "m/" + id + "p"]);
  return jres(env, { ok: true });
}

export async function handleUploads(request, env, url, mail) {
  const p = url.pathname, m = request.method;
  if (p === "/api/media" && m === "GET") {
    const list = await loadList(env);
    return jres(env, list.map(it => publicItem(it, url.origin)), 200, { "cache-control": "public, max-age=20" });
  }
  const mm = /^\/m\/([a-f0-9]{16})(p?)$/.exec(p);
  if (mm && (m === "GET" || m === "HEAD")) {
    const list = await loadList(env), it = list.find(x => x.id === mm[1]);
    if (!it) return new Response("Not found", { status: 404 });
    return serveMedia(request, env, "m/" + mm[1] + mm[2], mm[2] ? "image/jpeg" : it.ct);
  }
  if (!p.startsWith("/api/owner/")) return null;
  if (!env.MEDIA) return jres(env, { ok: false, error: "no-storage" }, 503);
  if (p === "/api/owner/login" && m === "POST") return login(request, env, url, mail);
  if (p === "/api/owner/verify" && (m === "GET" || m === "POST")) return verify(request, env, url);
  if (p === "/api/owner/me" && m === "GET") return jres(env, { in: await authed(request, env), count: (await loadList(env)).length, max: MAX_ITEMS });
  if (p === "/api/owner/upload" && m === "POST") return upload(request, env, url);
  if (p === "/api/owner/poster" && m === "POST") return poster(request, env, url);
  if (p === "/api/owner/delete" && m === "POST") return del(request, env, url);
  if (p === "/api/owner/logout" && m === "POST") {
    const sid = getCookie(request, "sd_owner").replace(/[^a-f0-9]/g, "");
    if (sid) await env.REVIEWS.delete("ses:" + sid);
    return jres(env, { ok: true }, 200, { "set-cookie": "sd_owner=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax" });
  }
  return jres(env, { ok: false }, 404);
}
