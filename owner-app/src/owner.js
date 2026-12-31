/* Everything the logged-in owner can do. `site` is always taken from the login, never trusted from the page. */
import { json, fail, hex, str, num, londonDay, parse, body } from "./util.js";
import { KEYS, clean, loadContent, saveContent, undoContent } from "./content.js";
import { mediaItem } from "./public.js";
import { report } from "./report.js";
import { vapid } from "./notify.js";
import { handleCrm } from "./crm.js";
const TYPES = { "image/jpeg": "photo", "image/png": "photo", "image/webp": "photo", "video/mp4": "video", "video/quicktime": "video", "video/webm": "video" };
const ID = /^[a-f0-9]{16}$/;

export async function handleOwner(request, env, url, me) {
  const p = url.pathname, get = request.method === "GET", post = request.method === "POST";
  const want = request.headers.get("x-site") || url.searchParams.get("site"), mine = want ? me.sites.find(s => s.site === want) : me.sites[0];
  if (!mine) return fail("site", 403);
  const site = mine.site, day = londonDay(), at = new Date().toISOString(), db = env.DB;

  if (p === "/api/crm") {              // customers and money: the owner's own, never the support login's
    if (mine.role !== "owner") return fail("role", 403);
    if (!(await db.prepare("SELECT crm FROM sites WHERE slug=?").bind(site).first())?.crm) return fail("off", 403);
    return get || post ? handleCrm(request, env, site, me.email) : fail("method", 405);
  }
  if (p === "/api/me" && get) {
    const s = await db.prepare("SELECT * FROM sites WHERE slug=?").bind(site).first(), { content, at: when } = await loadContent(env, site);
    const [enq, rev, med, log] = (await db.batch([
      db.prepare("SELECT id,name,phone,email,message,service,quoted,source,status,value,note,day,created_at,read_at,replied_at FROM enquiries WHERE site=? ORDER BY created_at DESC LIMIT 1000").bind(site),
      db.prepare("SELECT id,name,role,stars,text,status,day FROM reviews WHERE site=? ORDER BY created_at DESC LIMIT 200").bind(site),
      db.prepare("SELECT * FROM media WHERE site=? ORDER BY created_at DESC LIMIT 300").bind(site),
      db.prepare("SELECT id,day,text FROM worklog WHERE site=? ORDER BY day DESC LIMIT 5").bind(site)])).map(r => r.results);
    const tasks = mine.role === "owner" ? (await db.prepare("SELECT id,title,due,done FROM tasks WHERE site=? AND (done IS NULL OR done>=?) ORDER BY created_at LIMIT 500").bind(site, londonDay(Date.now() - 60 * 864e5)).all()).results : [];
    return json({ ok: true, tasks, demo: !!env.DEMO, email: me.email, person: mine.person || "", role: mine.role, sites: me.sites.map(x => ({ slug: x.site, name: x.name })),
      site: { slug: s.slug, name: s.name, url: s.url, phone: s.phone, googleReview: s.google_review, theme: parse(s.theme, {}), crm: !!s.crm && mine.role === "owner", crmLink: mine.role === "owner" ? s.crm_link || "" : "" },
      content, updated: when, enquiries: enq, reviews: rev, photos: med.map(x => mediaItem(env, url.origin, x)), work: log, today: day });
  }
  if (p === "/api/report" && get) return json({ ok: true, ...(await report(env, site, url.searchParams.get("month"))) });
  if (p === "/api/push" && get) return json({ ok: true, key: (await vapid(env)).pub });
  if (p === "/api/alert" && get) {
    const w = (await db.prepare("SELECT name FROM enquiries WHERE site=? AND status='new' ORDER BY created_at DESC").bind(site).all()).results, y = mine.role === "owner" && await db.prepare("SELECT q.id,q.total,c.name FROM quotes q JOIN jobs j ON j.quote=q.id JOIN customers c ON c.id=q.customer WHERE q.site=? AND q.decided_by='them' AND q.decided_day>=? AND j.day='' AND j.status='booked' ORDER BY j.created_at DESC LIMIT 1").bind(site, londonDay(Date.now() - 864e5)).first(), m = mine.role === "owner" ? (await db.prepare("SELECT COUNT(*) AS n FROM invoices WHERE site=? AND plan IS NOT NULL AND day=? AND sent_day IS NULL AND paid_day IS NULL AND off_day IS NULL").bind(site, londonDay()).first()).n : 0, r = await db.prepare("SELECT COUNT(*) AS n FROM reviews WHERE site=? AND status='pending'").bind(site).first();
    return json(y ? { title: `${y.name} said yes to £${y.total}`, body: "Tap to book it in", go: "quote/" + y.id } : w.length ? { title: w.length === 1 ? `${w[0].name} got in touch` : `${w.length} people are waiting`, body: w.length === 1 ? "Tap to reply" : w.slice(0, 3).map(x => x.name).join(", "), go: "enquiries" } : m ? { title: m === 1 ? "A monthly invoice is ready" : `${m} monthly invoices are ready`, body: "Tap to check and send", go: "money" } : r.n ? { title: "You have a new review", body: "Tap to read and approve it", go: "website/reviews" } : { title: mine.name, body: "Open your app", go: "" });
  }
  if (p === "/api/photo" && request.method === "PUT") {
    const ct = (request.headers.get("content-type") || "").split(";")[0].toLowerCase(), kind = TYPES[ct], len = +(request.headers.get("content-length") || 0);
    if (!kind) return fail("type", 415);
    if (!len || len > (kind === "video" ? 60 : 12) * 1048576) return fail("big", 413);
    if ((await db.prepare("SELECT COUNT(*) AS n FROM media WHERE site=?").bind(site).first()).n >= 300) return fail("full", 409);
    const m = { id: hex(8), kind, caption: str(url.searchParams.get("caption"), 160), w: Math.round(num(url.searchParams.get("w"), 0, 20000)), h: Math.round(num(url.searchParams.get("h"), 0, 20000)) };
    await env.MEDIA.put(`sites/${site}/${m.id}`, request.body, { httpMetadata: { contentType: ct } });
    await db.prepare("INSERT INTO media(id,site,kind,ct,caption,w,h,day,created_at) VALUES(?,?,?,?,?,?,?,?,?)").bind(m.id, site, kind, ct, m.caption, m.w, m.h, day, at).run();
    return json({ ok: true, item: mediaItem(env, url.origin, m) });
  }
  if (!post) return fail("not-found", 404);
  const d = await body(request, 60000);
  if (!d) return fail("format");

  if (p === "/api/task") {             // the owner's own to-do list, never the support login's
    if (mine.role !== "owner") return fail("role", 403);
    const own = ID.test(d.id || ""), auto = /^x:[a-z0-9\/-]{1,80}$/.test(d.id || ""), later = n => londonDay(Date.now() + Math.round(num(n, 1, 90)) * 864e5);
    if (d.op === "add") {
      const t = { id: hex(8), title: str(d.title, 140), due: /^\d{4}-\d{2}-\d{2}$/.test(d.due || "") && d.due > day ? d.due : day, done: null };
      if (!t.title) return fail("text");
      if ((await db.prepare("SELECT COUNT(*) AS n FROM tasks WHERE site=? AND done IS NULL AND title<>''").bind(site).first()).n >= 200) return fail("many", 409);
      await db.prepare("INSERT INTO tasks(site,id,title,due,created_at) VALUES(?,?,?,?,?)").bind(site, t.id, t.title, t.due, at).run();
      return json({ ok: true, item: t });
    }
    if (!own && !auto) return fail("id");
    if (d.op === "later" && auto) await db.prepare("INSERT INTO tasks(site,id,due,created_at) VALUES(?,?,?,?) ON CONFLICT(site,id) DO UPDATE SET due=excluded.due").bind(site, d.id, later(d.days), at).run();
    else if (d.op === "delete") await db.prepare("DELETE FROM tasks WHERE site=? AND id=?").bind(site, d.id).run();
    else if (own && ["later", "done", "undone"].includes(d.op)) {
      const r = await (d.op === "later" ? db.prepare("UPDATE tasks SET due=? WHERE site=? AND id=? RETURNING id").bind(later(d.days), site, d.id) : db.prepare("UPDATE tasks SET done=? WHERE site=? AND id=? RETURNING id").bind(d.op === "done" ? day : null, site, d.id)).first();
      if (!r) return fail("id", 404);
    } else return fail("op");
    return json({ ok: true, item: await db.prepare("SELECT id,title,due,done FROM tasks WHERE site=? AND id=?").bind(site, d.id).first() });
  }

  if (p === "/api/content") {
    if (!KEYS.includes(d.key)) return fail("key");
    if (d.key === "card" && mine.role !== "owner") return fail("role", 403);
    if (d.undo) { if (!(await undoContent(env, site, d.key, me.email))) return fail("nothing", 409); }
    else { const v = clean(d.key, d.value); if (!v) return fail("format"); await saveContent(env, site, d.key, v, me.email); }
    const { content } = await loadContent(env, site);
    return json({ ok: true, value: content[d.key] });
  }
  if (p === "/api/enquiry") {
    if (!ID.test(d.id || "")) return fail("id");
    const e = await db.prepare("SELECT * FROM enquiries WHERE id=? AND site=?").bind(d.id, site).first();
    if (!e) return fail("id", 404);
    if (d.op === "delete") { await db.prepare("DELETE FROM enquiries WHERE id=? AND site=?").bind(d.id, site).run(); return json({ ok: true }); }
    if (d.op === "read") e.read_at ||= at;
    else if (d.op === "note") e.note = str(d.note, 2000);
    else if (d.op === "status" && ["new", "replied", "won", "lost"].includes(d.status)) {
      e.status = d.status; e.read_at ||= at;
      if (d.status === "new") e.replied_at = null; else e.replied_at ||= at;
      e.closed_day = d.status === "won" || d.status === "lost" ? e.closed_day || day : null;
      e.value = d.status === "won" ? Math.round(num(d.value, 0, 9999999) * 100) / 100 : null;
    } else return fail("op");
    await db.prepare("UPDATE enquiries SET status=?,value=?,note=?,read_at=?,replied_at=?,closed_day=? WHERE id=? AND site=?").bind(e.status, e.value, e.note, e.read_at, e.replied_at, e.closed_day, e.id, site).run();
    const { site: _s, closed_day: _c, customer: _k, ...item } = e;
    return json({ ok: true, item });
  }
  if (p === "/api/review") {
    if (!ID.test(d.id || "") || !["live", "off"].includes(d.status)) return fail("format");
    const r = await db.prepare("UPDATE reviews SET status=? WHERE id=? AND site=? RETURNING id").bind(d.status, d.id, site).first();
    return r ? json({ ok: true }) : fail("id", 404);
  }
  if (p === "/api/photo") {
    if (!ID.test(d.id || "")) return fail("id");
    if (d.op === "delete") {
      const r = await db.prepare("DELETE FROM media WHERE id=? AND site=? RETURNING id").bind(d.id, site).first();
      if (!r) return fail("id", 404);
      await env.MEDIA.delete(`sites/${site}/${d.id}`);
      return json({ ok: true });
    }
    const r = await db.prepare("UPDATE media SET caption=? WHERE id=? AND site=? RETURNING id").bind(str(d.caption, 160), d.id, site).first();
    return r ? json({ ok: true }) : fail("id", 404);
  }
  if (p === "/api/push") {
    const ep = str(d.endpoint, 1000);
    if (!/^https:\/\/[^\s/]+\.(googleapis\.com|push\.apple\.com|mozilla\.com|windows\.com)\//.test(ep)) return fail("endpoint");
    if (d.off) await db.prepare("DELETE FROM push_subs WHERE endpoint=? AND site=?").bind(ep, site).run();
    else await db.prepare("INSERT OR REPLACE INTO push_subs(endpoint,site,email,created_at) VALUES(?,?,?,?)").bind(ep, site, me.email, at).run();
    return json({ ok: true });
  }
  if (p === "/api/work") {             // Adrian's own log of what he did, shown to the client
    if (mine.role !== "support") return fail("role", 403);
    if (d.op === "delete") { await db.prepare("DELETE FROM worklog WHERE id=? AND site=?").bind(str(d.id, 16), site).run(); return json({ ok: true }); }
    const w = { id: hex(8), day: /^\d{4}-\d{2}-\d{2}$/.test(d.day || "") && d.day <= day ? d.day : day, text: str(d.text, 300) };
    if (!w.text) return fail("text");
    await db.prepare("INSERT INTO worklog(id,site,day,text) VALUES(?,?,?,?)").bind(w.id, site, w.day, w.text).run();
    return json({ ok: true, item: w });
  }
  return fail("not-found", 404);
}
