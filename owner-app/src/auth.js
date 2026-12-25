/* Login without passwords: an email with an 8-digit code and a one-tap link.
   Codes belong to one email address, work once, last 15 minutes and stop after 5 wrong tries.
   One address gets 20 code tries a day from everywhere put together, so slow guessing gets nowhere. The link still works then.
   Codes, links and sessions are stored scrambled, so a copy of the database can't be used to log in. */
import { json, fail, hex, sha, str, esc, isEmail, body, allow, who } from "./util.js";
import { mail } from "./notify.js";
const LIFE = 365 * 86400, now = () => Math.floor(Date.now() / 1000);
const cookie = (name, v, age) => `${name}=${v}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
const readCookie = (r, name) => ((r.headers.get("cookie") || "").match(new RegExp("(?:^|;\\s*)" + name + "=([a-f0-9]{64})")) || [])[1];
const codeHash = (env, email, code) => sha(email + env.SALT + code);
const address = v => { const e = str(v, 254).toLowerCase(); return isEmail(e) && !e.includes("|") ? e : ""; };

/* A phone that has logged in before keeps a second cookie that only proves that. Its codes and its daily
   allowance are kept apart ("|known"), so a stranger asking for codes all day can't lock the owner out of it. */
const knownMark = (env, email) => sha("known|" + env.SALT + "|" + email);
const slot = async (request, env, email) => readCookie(request, "sd_known") === await knownMark(env, email) ? email + "|known" : email;

async function signIn(env, email, res) {
  const t = hex(32);
  await env.DB.prepare("INSERT INTO sessions(token_hash,email,expires,created_at) VALUES(?,?,?,?)").bind(await sha(t), email, now() + LIFE, new Date().toISOString()).run();
  res.headers.append("set-cookie", cookie("sd_app", t, LIFE)); res.headers.append("set-cookie", cookie("sd_known", await knownMark(env, email), 2 * LIFE));
  return res;
}
export async function session(request, env) {
  const t = readCookie(request, "sd_app");
  if (!t) return null;
  const s = await env.DB.prepare("SELECT email FROM sessions WHERE token_hash=? AND expires>?").bind(await sha(t), now()).first();
  if (!s) return null;
  const { results } = await env.DB.prepare("SELECT m.site,m.role,m.name AS person,s.name FROM members m JOIN sites s ON s.slug=m.site WHERE m.email=? ORDER BY m.rowid").bind(s.email).all();
  return results.length ? { email: s.email, sites: results } : null;
}
async function login(request, env, url, ctx) {
  const d = await body(request, 500), email = address(d?.email);
  if (!email) return fail("email");
  const key = await slot(request, env, email), k = await sha(key);
  if (!(await allow(env, "login:ip:" + await who(request, env), 10, 900)) || !(await allow(env, "login:to:" + k, 4, 900)) || !(await allow(env, "login:day:" + k, 20, 86400))) return fail("slow", 429);
  const m = await env.DB.prepare("SELECT s.name FROM members m JOIN sites s ON s.slug=m.site WHERE m.email=? LIMIT 1").bind(email).first();
  if (m) {
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 100000000).padStart(8, "0"), link = hex(32), t = now();
    // a code less than a minute old is left alone: the one already in the inbox still works
    const made = await env.DB.prepare("INSERT INTO logins(email,code_hash,link_hash,tries,expires) VALUES(?,?,?,0,?) ON CONFLICT(email) DO UPDATE SET code_hash=excluded.code_hash,link_hash=excluded.link_hash,tries=0,expires=excluded.expires WHERE logins.expires<? OR logins.tries>=5 RETURNING email").bind(key, await codeHash(env, email, code), await sha(link), t + 900, t + 840).first();
    if (!made) return json({ ok: true });
    const to = `${new URL(env.APP_URL).origin}/api/verify?t=${link}`;
    ctx.waitUntil(mail(env, email, `${code} is your login code`, `Your code for ${m.name}: ${code}\n\nOr open this link: ${to}\n\nUse it in the next 15 minutes. After that you stay logged in, so you won't need a new code each time. If you didn't ask for it, ignore this email.`,
      `<p>Your code for ${esc(m.name)}:</p><p style="font-size:44px;font-weight:800;letter-spacing:8px;margin:8px 0">${code}</p><p><a href="${to}" style="color:#0b2a33;font-weight:700">Or tap here to log in</a></p><p style="color:#5b6b72;font-size:15px">Use it in the next 15 minutes. After that you stay logged in, so you won't need a new code each time. If you didn't ask for it, ignore this email.</p>`));
  }
  return json({ ok: true });      // same answer either way, so nobody can find out who has an account
}
async function code(request, env) {
  const d = await body(request, 500), email = address(d?.email), c = String(d?.code || "").replace(/\D/g, "");
  if (!email || c.length !== 8) return fail("code");
  const key = await slot(request, env, email);
  if (!(await allow(env, "code:ip:" + await who(request, env), 20, 900)) || !(await allow(env, "code:day:" + await sha(key), 20, 86400))) return fail("slow", 429);
  const r = await env.DB.prepare("UPDATE logins SET tries=tries+1 WHERE email=? AND expires>? AND tries<5 RETURNING code_hash").bind(key, now()).first();
  if (!r || r.code_hash !== await codeHash(env, email, c)) return fail("code");
  const used = await env.DB.prepare("DELETE FROM logins WHERE email=? AND code_hash=? RETURNING email").bind(key, r.code_hash).first();
  return used ? signIn(env, email, json({ ok: true })) : fail("code");
}
const page = b => new Response(`<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Log in</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:20px/1.45 system-ui,sans-serif;background:#0b2a33;color:#fff;padding:28px;box-sizing:border-box}h1{font-size:44px;line-height:1;letter-spacing:-.03em;margin:0 0 24px}button,a{display:block;width:100%;box-sizing:border-box;min-height:60px;border:0;border-radius:14px;background:#ffd21f;color:#0b2a33;font:700 21px/60px system-ui;text-align:center;text-decoration:none}</style><main>${b}</main>`, { headers: { "content-type": "text/html;charset=utf-8", "cache-control": "no-store", "referrer-policy": "same-origin", "x-content-type-options": "nosniff", "x-frame-options": "DENY", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'" } });
async function verify(request, env, url) {
  const raw = request.method === "POST" ? (await request.formData()).get("t") : url.searchParams.get("t"), t = String(raw || "").replace(/[^a-f0-9]/g, "");
  const gone = () => page(`<h1>That link has been used or has run out.</h1><a href="/">Get a new code</a>`);
  if (t.length !== 64) return gone();
  const h = await sha(t);
  if (request.method === "GET") {  // opening the link only shows a button, so email scanners can't use it up
    const w = await env.DB.prepare("SELECT email FROM logins WHERE link_hash=? AND expires>?").bind(h, now()).first();
    return w ? page(`<h1>Ready to go in?</h1><p style="overflow-wrap:anywhere;margin:0 0 24px">You're logging in as ${esc(w.email.split("|")[0])}. Not you? Close this page.</p><form method="post"><input type="hidden" name="t" value="${t}"><button>Open my website app</button></form>`) : gone();
  }
  const r = await env.DB.prepare("DELETE FROM logins WHERE link_hash=? AND expires>? RETURNING email").bind(h, now()).first();
  return r ? signIn(env, r.email.split("|")[0], new Response(null, { status: 303, headers: { location: "/", "cache-control": "no-store" } })) : gone();
}
export async function handleAuth(request, env, url, ctx) {
  const p = url.pathname, post = request.method === "POST";
  if (!env.SALT && ["/api/verify", "/api/login", "/api/code"].includes(p)) { console.error("SALT secret is missing: logins are off"); return fail("setup", 503); }
  if (p === "/api/verify" && (post || request.method === "GET")) return verify(request, env, url);
  if (p === "/api/login" && post) return login(request, env, url, ctx);
  if (p === "/api/code" && post) return code(request, env);
  if (p === "/api/logout" && post) {
    const t = readCookie(request, "sd_app"), me = t && await session(request, env), all = (await body(request, 100))?.all === true;
    if (me && all) await env.DB.batch([env.DB.prepare("DELETE FROM sessions WHERE email=?").bind(me.email), env.DB.prepare("DELETE FROM push_subs WHERE email=?").bind(me.email), env.DB.prepare("DELETE FROM logins WHERE email IN (?,?)").bind(me.email, me.email + "|known")]);
    else if (t) await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await sha(t)).run();
    return json({ ok: true }, 200, { "set-cookie": cookie("sd_app", "", 0) });
  }
  return null;
}
