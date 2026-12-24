/* What a client's website talks to: reads prices, hours, reviews and photos; sends enquiries, reviews and visit counts. */
import { json, fail, hex, str, num, esc, isEmail, money, londonDay, parse, body, allow, who } from "./util.js";
import { loadContent } from "./content.js";
import { mail, push, owners, button } from "./notify.js";
const SOURCES = ["google", "facebook", "instagram", "tiktok", "whatsapp", "nextdoor", "linkedin", "qr", "direct", "other"], TAPS = ["call", "whatsapp", "email", "map"];
const BOT = /bot|crawl|spider|facebookexternalhit|slurp|preview|headless|lighthouse|monitor|curl|python|wget/i;

export const mediaItem = (env, origin, m) => ({ id: m.id, kind: m.kind, caption: m.caption || "", w: m.w, h: m.h, url: m.src || (env.MEDIA_URL ? env.MEDIA_URL(m.id) : `${origin}/m/${m.id}`) });

export async function handlePublic(request, env, url, ctx) {
  const m = url.pathname.match(/^\/p\/([a-z0-9-]{1,60})\/(site|enquiry|review|hit)$/);
  if (!m) return null;
  const [, slug, act] = m, site = await env.DB.prepare("SELECT * FROM sites WHERE slug=?").bind(slug).first();
  if (!site) return fail("site", 404);
  if (act === "site") {
    if (request.method !== "GET") return fail("method", 405);
    const [{ content }, rv, md] = await Promise.all([loadContent(env, slug),
      env.DB.prepare("SELECT name,role,stars,text,day FROM reviews WHERE site=? AND status='live' ORDER BY created_at DESC LIMIT 60").bind(slug).all(),
      env.DB.prepare("SELECT * FROM media WHERE site=? ORDER BY created_at DESC LIMIT 60").bind(slug).all()]);
    const today = londonDay(), n = content.notice;
    return json({
      prices: content.prices.items.filter(i => !i.hidden).map(({ hidden, ...i }) => i), hours: content.hours,
      notice: n.on && (!n.until || n.until >= today) ? n.text : "", reviews: rv.results, photos: md.results.map(x => mediaItem(env, url.origin, x))
    }, 200, { "access-control-allow-origin": "*", "cache-control": "public, max-age=20" });
  }
  const origin = request.headers.get("origin"), ok = parse(site.origins, []).includes(origin);
  const cors = ok ? { "access-control-allow-origin": origin, vary: "Origin" } : {};
  const done = (o = { ok: true }, s = 200) => json(o, s, cors);
  if (!ok) return fail("origin", 403);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...cors, "access-control-allow-methods": "POST", "access-control-allow-headers": "content-type", "access-control-max-age": "86400" } });
  if (request.method !== "POST") return done({ ok: false }, 405);
  const d = await body(request, 8000);
  if (!d) return done({ ok: false, error: "format" }, 400);
  const day = londonDay(), at = new Date().toISOString(), ip = await who(request, env);

  if (act === "hit") {
    if (BOT.test(request.headers.get("user-agent") || "") || !(await allow(env, "hit:" + slug + ip, 200, 3600))) return done();
    const add = (kind, name) => env.DB.prepare("INSERT INTO hits(site,day,kind,name,n) VALUES(?,?,?,?,1) ON CONFLICT(site,day,kind,name) DO UPDATE SET n=n+1").bind(slug, day, kind, name), q = [];
    if (TAPS.includes(d.tap)) q.push(add("tap", d.tap));
    else if (d.visit) q.push(add("visit", "all"), add("source", SOURCES.includes(d.source) ? d.source : "other"));
    if (q.length) await env.DB.batch(q);
    return done();
  }
  if (d.website) return done();                       // a hidden box only robots fill in: pretend it worked
  if (!(await allow(env, act + ":" + slug + ip, 6, 3600)) || !(await allow(env, act + ":" + slug, 300, 86400))) return done({ ok: false, error: "slow" }, 429);

  if (act === "enquiry") {
    const e = { name: str(d.name, 80), phone: str(d.phone, 40), email: str(d.email, 190), message: str(d.message, 3000), service: str(d.service, 80), quoted: d.quoted ? num(d.quoted, 0, 999999) : null, source: SOURCES.includes(d.source) ? d.source : "direct" };
    if (e.email && !isEmail(e.email)) return done({ ok: false, error: "email" }, 400);
    if (!e.name || (e.phone.replace(/\D/g, "").length < 7 && !e.email)) return done({ ok: false, error: "contact" }, 400);
    await env.DB.prepare("INSERT INTO enquiries(id,site,name,phone,email,message,service,quoted,source,day,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)").bind(hex(8), slug, e.name, e.phone, e.email, e.message, e.service, e.quoted, e.source, day, at).run();
    ctx.waitUntil((async () => {
      await push(env, slug);
      const facts = [e.service, e.quoted ? "saw " + money(e.quoted) : "", e.phone, e.email].filter(Boolean);
      for (const to of await owners(env, slug)) await mail(env, to, `${e.name} got in touch`, `${e.name}\n${facts.join("\n")}\n\n${e.message}\n\nReply in your app: ${env.APP_URL || url.origin}`,
        `<p style="font-size:30px;font-weight:800;line-height:1.1;margin:0 0 8px">${esc(e.name)} got in touch</p><p>${facts.map(esc).join("<br>")}</p><p style="font-size:22px;line-height:1.4">${esc(e.message).replace(/\n/g, "<br>")}</p>${button(env.APP_URL || url.origin, "Reply in your app")}`);
    })());
    return done();
  }
  const r = { name: str(d.name, 60), role: str(d.role, 60), stars: Math.round(num(d.stars, 0, 5)), text: str(d.text, 1500) };
  if (!r.name || !r.stars || r.text.length < 3) return done({ ok: false, error: "missing" }, 400);
  await env.DB.prepare("INSERT INTO reviews(id,site,name,role,stars,text,day,created_at) VALUES(?,?,?,?,?,?,?,?)").bind(hex(8), slug, r.name, r.role, r.stars, r.text, day, at).run();
  ctx.waitUntil((async () => {
    await push(env, slug);
    for (const to of await owners(env, slug)) await mail(env, to, `New review: ${r.stars} out of 5 from ${r.name}`, `${r.name}: ${r.text}\n\nIt isn't on your website yet. Approve it in your app: ${env.APP_URL || url.origin}/#website/reviews`, `<p>${r.stars} out of 5 from <b>${esc(r.name)}</b></p><p style="font-size:22px">${esc(r.text)}</p><p>It isn't on your website yet.</p>${button((env.APP_URL || url.origin) + "/#website/reviews", "Read and approve")}`);
  })());
  return done();
}
