/* The monthly report: plain numbers from the site's own records, compared with the month before. */
import { londonDay, money, esc } from "./util.js";
import { mail, owners, button } from "./notify.js";
export const prevMonth = m => { let [y, k] = m.split("-").map(Number); return k === 1 ? `${y - 1}-12` : `${y}-${String(k - 1).padStart(2, "0")}`; };
export const monthName = (m, o = { month: "long" }) => new Date(m + "-15T12:00:00Z").toLocaleDateString("en-GB", { ...o, timeZone: "UTC" });
const NAMES = { google: "Google", facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok", whatsapp: "WhatsApp", nextdoor: "Nextdoor", linkedin: "LinkedIn", qr: "Your QR code", direct: "Typed your address", other: "Other websites" };

async function numbers(env, site, m, upTo) {
  const a = m + "-01", b = m + "-" + String(upTo).padStart(2, "0"), q = s => env.DB.prepare(s).bind(site, a, b);
  const [hits, enq, won, rev, pics, log] = (await env.DB.batch([
    q("SELECT day,kind,name,n FROM hits WHERE site=? AND day>=? AND day<=?"),
    q("SELECT status,value,created_at,replied_at FROM enquiries WHERE site=? AND day>=? AND day<=?"),
    q("SELECT COUNT(*) AS n, COALESCE(SUM(value),0) AS total FROM enquiries WHERE site=? AND status='won' AND closed_day>=? AND closed_day<=?"),
    q("SELECT COUNT(*) AS n FROM reviews WHERE site=? AND status='live' AND day>=? AND day<=?"),
    q("SELECT COUNT(*) AS n FROM media WHERE site=? AND day>=? AND day<=?"),
    q("SELECT day,text FROM worklog WHERE site=? AND day>=? AND day<=? ORDER BY day DESC")
  ])).map(r => r.results);
  const days = {}, by = { source: {}, tap: {} };
  let visits = 0;
  for (const h of hits) { if (h.kind === "visit") { visits += h.n; days[h.day] = (days[h.day] || 0) + h.n; } else if (by[h.kind]) by[h.kind][h.name] = (by[h.kind][h.name] || 0) + h.n; }
  const waits = enq.filter(e => e.replied_at).map(e => (Date.parse(e.replied_at) - Date.parse(e.created_at)) / 60000).sort((x, y) => x - y);
  return {
    visits, days, sources: Object.entries(by.source).map(([k, n]) => ({ key: k, name: NAMES[k] || k, n })).sort((x, y) => y.n - x.n),
    taps: { call: by.tap.call || 0, whatsapp: by.tap.whatsapp || 0, email: by.tap.email || 0 },
    enquiries: enq.length, waiting: enq.filter(e => e.status === "new").length, replyMins: waits.length ? Math.round(waits[Math.floor((waits.length - 1) / 2)]) : null,
    won: won[0].n, value: won[0].total, reviews: rev[0].n, photos: pics[0].n, work: log
  };
}
function tip(r) {
  if (r.waiting) return { text: `${r.waiting === 1 ? "One person is" : r.waiting + " people are"} still waiting for an answer. Start there.`, go: "enquiries" };
  if (r.replyMins > 240) return { text: `Half your replies took longer than ${Math.round(r.replyMins / 60)} hours. Turn on phone alerts and you'll hear about each one as it lands.`, go: "account" };
  if (!r.photos) return { text: "No new photos this month. Add two or three from recent jobs, so the site looks as busy as you are.", go: "website/photos" };
  if (!r.reviews) return { text: "No new reviews this month. Pick your happiest customer and send them the link.", go: "website/reviews" };
  if (r.sources[0]) return { text: `Most people came from ${r.sources[0].name === "Typed your address" ? "typing your address in" : r.sources[0].name}. Keep that going before you try anything new.`, go: "" };
  return { text: "Share your website address where your customers already are, so there's something to count next month.", go: "" };
}
export async function report(env, site, month) {
  const today = londonDay(), now = today.slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month || "") || month > now) month = now;
  const len = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate(), partial = month === now, upTo = partial ? +today.slice(8) : len;
  const before = prevMonth(month), blen = new Date(Date.UTC(+before.slice(0, 4), +before.slice(5), 0)).getUTCDate();
  // A month that isn't over is compared with the same number of days last month, or it would always look like a drop.
  const [cur, last, first] = await Promise.all([numbers(env, site, month, upTo), numbers(env, site, before, partial ? Math.min(upTo, blen) : blen), env.DB.prepare("SELECT MIN(d) AS d FROM (SELECT MIN(day) AS d FROM hits WHERE site=? UNION ALL SELECT MIN(day) FROM enquiries WHERE site=?)").bind(site, site).first()]);
  const start = first?.d || today, months = [];
  for (let m = now; m >= start.slice(0, 7) && months.length < 24; m = prevMonth(m)) months.push(m);
  return { month, name: monthName(month), partial, length: len, upTo, cur, last: start <= before + "-01" ? { name: monthName(before), visits: last.visits, enquiries: last.enquiries, won: last.won, value: last.value, replyMins: last.replyMins } : null, months, tip: tip(cur) };
}
export async function emailReports(env) {
  // A few sites a visit, one try a day each. 'sent' is only written once it went, so a visit that's cut short is picked up the next morning.
  const day = londonDay(), month = prevMonth(day.slice(0, 7)), { results } = await env.DB.prepare("SELECT s.slug,s.name FROM sites s LEFT JOIN meta m ON m.key='report:'||s.slug||':'||? WHERE m.value IS NULL OR (m.value LIKE 'try:%' AND m.value<?) ORDER BY m.value IS NOT NULL,s.slug LIMIT 5").bind(month, "try:" + day).all();
  for (const s of results) {
    const key = `report:${s.slug}:${month}`;
    if (!(await env.DB.prepare("INSERT INTO meta(key,value) VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=?2 WHERE value LIKE 'try:%' AND value<?2 RETURNING key").bind(key, "try:" + day).first())) continue;   // never twice
    const { cur: c, name, tip: t } = await report(env, s.slug, month);
    const done = () => env.DB.prepare("UPDATE meta SET value='sent' WHERE key=?").bind(key).run();
    if (!c.visits && !c.enquiries) { await done(); continue; }
    let went = false;
    const lines = [[c.visits, "visits to your website"], [c.enquiries, "people got in touch"], ...(c.won ? [[money(c.value), `of work won from ${c.won} of them`]] : [])];
    const link = `${env.APP_URL}/#report/${month}`;
    for (const to of await owners(env, s.slug)) went = await mail(env, to, `${name}: how your website did`, lines.map(l => l.join(" ")).join("\n") + `\n\n${t.text}\n\n${link}`,
      `<p style="font-size:26px;font-weight:800;margin:0 0 18px">${esc(s.name)} in ${name}</p>${lines.map(([n, l]) => `<p style="margin:0 0 14px"><b style="font-size:46px;line-height:1">${n}</b><br>${esc(l)}</p>`).join("")}<p>${esc(t.text)}</p>${button(link, "Open the full report")}`).catch(e => { console.error("report email", String(e)); return false; }) || went;
    if (went) await done();
  }
}
