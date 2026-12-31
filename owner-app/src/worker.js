/* Owner app: one private app for every client website we look after.
   /            the app (public/)            /p/<site>/...  what the client's website reads and sends
   /api/...     the logged-in owner          /m/<id>        photos and videos
   /d/<key>     a quote or invoice, for the customer
   /c/<site>    the owner's business card, once they have turned it on
   Bindings: DB (D1), MEDIA (R2), ASSETS. Vars: APP_URL, MAIL_MODE, MAIL_FROM. Secrets: RESEND_API_KEY, SALT. */
import { json, fail, londonDay } from "./util.js";
import { handleAuth, session } from "./auth.js";
import { handlePublic } from "./public.js";
import { handleOwner } from "./owner.js";
import { handleDoc } from "./doc.js";
import { handleCard } from "./card.js";
import { emailReports } from "./report.js";
import { push } from "./notify.js";
import { billPlans, sendPlans } from "./plans.js";

async function media(request, env, id) {
  const m = await env.DB.prepare("SELECT site,ct FROM media WHERE id=?").bind(id).first(), key = m && `sites/${m.site}/${id}`;
  if (!m) return new Response("Not found", { status: 404 });
  const h = { "content-type": m.ct || "application/octet-stream", "accept-ranges": "bytes", "cache-control": "public, max-age=31536000, immutable", "access-control-allow-origin": "*", "x-content-type-options": "nosniff" };
  const r = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get("range") || "");
  if (r) {
    const head = await env.MEDIA.head(key); if (!head) return new Response("Not found", { status: 404 });
    const a = +r[1], b = Math.min(r[2] ? +r[2] : head.size - 1, head.size - 1);
    if (a > b) return new Response(null, { status: 416, headers: { "content-range": `bytes */${head.size}` } });
    const o = await env.MEDIA.get(key, { range: { offset: a, length: b - a + 1 } });
    return new Response(o.body, { status: 206, headers: { ...h, "content-range": `bytes ${a}-${b}/${head.size}`, "content-length": String(b - a + 1) } });
  }
  const o = await env.MEDIA.get(key);
  return o ? new Response(o.body, { headers: { ...h, "content-length": String(o.size) } }) : new Response("Not found", { status: 404 });
}
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url), p = url.pathname;
    try {
      if (p.startsWith("/p/")) return (await handlePublic(request, env, url, ctx)) || fail("not-found", 404);
      if (p.startsWith("/d/")) return await handleDoc(request, env, url, ctx);
      if (p.startsWith("/c/")) return await handleCard(request, env, url);
      const m = p.match(/^\/m\/([a-f0-9]{16})$/);
      if (m && request.method === "GET") return await media(request, env, m[1]);
      if (p.startsWith("/api/")) {
        const o = request.headers.get("origin");
        if (request.method !== "GET" && ((o && o !== url.origin) || (p !== "/api/verify" && request.headers.get("x-sd") !== "1"))) return fail("origin", 403);
        const a = await handleAuth(request, env, url, ctx); if (a) return a;
        const me = await session(request, env);
        return me ? await handleOwner(request, env, url, me) : fail("login", 401);
      }
    } catch (e) { console.error(p, e?.stack || String(e)); return json({ ok: false, error: "server" }, 500); }
    return env.ASSETS ? env.ASSETS.fetch(request) : fail("not-found", 404);
  },
  /* Two visits a morning from one trigger, because each visit is only allowed 50 calls to the database.
     8:00 tidy up, raise the monthly invoices, nudge about anyone left waiting overnight.
     9:00 email any invoices that were left over, and in the first week of the month send last month's reports, a few sites a day. */
  async scheduled(event, env) {
    if (new Date(event.scheduledTime).getUTCHours() === 9) {
      await sendPlans(env, londonDay()).catch(e => console.error("plan emails", e?.stack || String(e)));
      if (+londonDay().slice(8) <= 7) await emailReports(env);
      return;
    }
    const now = Math.floor(Date.now() / 1000), old = londonDay(Date.now() - 730 * 864e5), tax = londonDay(Date.now() - 2557 * 864e5);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM limits WHERE expires<?").bind(now), env.DB.prepare("DELETE FROM logins WHERE expires<?").bind(now),
      env.DB.prepare("DELETE FROM sessions WHERE expires<?").bind(now),
      env.DB.prepare("DELETE FROM enquiries WHERE day<?").bind(old),         // customers' details are not kept longer than two years
      env.DB.prepare("DELETE FROM tasks WHERE done<? OR (title='' AND due<?)").bind(old, old),
      env.DB.prepare("DELETE FROM quotes WHERE day<? OR (day<? AND status<>'yes')").bind(tax, old), env.DB.prepare("DELETE FROM invoices WHERE day<?").bind(tax)      // seven years covers tax records
    ]);
    await billPlans(env).catch(e => console.error("plans", e?.stack || String(e)));       // the rest of the morning still happens
    const { results } = await env.DB.prepare("SELECT site FROM enquiries WHERE status='new' AND created_at<? GROUP BY site ORDER BY RANDOM() LIMIT 8").bind(new Date(Date.now() - 12 * 36e5).toISOString()).all();
    for (const r of results) await push(env, r.site);
  }
};
