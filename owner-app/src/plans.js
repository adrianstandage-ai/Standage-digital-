/* Monthly invoices. Each morning, every plan whose day has come gets its invoice, once. Then it's emailed, or waits for the owner's tap, whichever they chose. */
import { hex, parse, esc, money, londonDay, isEmail } from "./util.js";
import { mail, owners, push, button, reaches } from "./notify.js";
import { BUSINESS, ready } from "./crm.js";
import { nextDay, plus } from "../public/forecast.js";
const MOST = 100, EMAILS = 20;           // a visit is allowed 50 calls to the database and 50 to anywhere else. What's left over goes on the next visit
const GAP = 600;                         // milliseconds between emails, so Resend never sees a burst
const J = k => `COALESCE(json_extract(b.json,'$.${k}'),'')`, READY = `${J("legal")}<>'' AND ${J("address")}<>'' AND ${J("bank")}<>'' AND length(${J("sort")})=8 AND length(${J("account")})=8`;      // the same rule as ready() in crm.js. The rest wait, and the app asks them for the missing details

export const month = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

export async function billPlans(env) {
  const db = env.DB, day = londonDay(), at = new Date().toISOString(), { results } = await db.prepare("SELECT p.*,c.name,c.address,b.json AS business FROM plans p JOIN customers c ON c.id=p.customer AND c.site=p.site JOIN sites s ON s.slug=p.site JOIN business b ON b.site=p.site WHERE s.crm=1 AND p.off_day IS NULL AND p.next<=? AND " + READY + " ORDER BY p.next LIMIT ?").bind(day, MOST).all();
  const run = [], sites = new Set();
  for (const p of results) {
    const b = { ...BUSINESS, ...parse(p.business, {}) };  if (!ready(b)) continue;
    const lines = [{ what: `${p.what}, ${month(p.next)}`.slice(0, 160), qty: 1, price: p.amount }];
    run.push(db.prepare("INSERT INTO invoices(id,site,customer,no,bill_to,lines,total,supplied,day,due,plan,mail,token,created_at) SELECT ?,?,?,(SELECT COALESCE(MAX(no),1000)+1 FROM invoices WHERE site=?),?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM plans WHERE id=? AND next=? AND off_day IS NULL) AND NOT EXISTS(SELECT 1 FROM invoices WHERE plan=? AND substr(supplied,1,7)=?)")
        .bind(hex(8), p.site, p.customer, p.site, JSON.stringify({ name: p.name, address: p.address }), JSON.stringify(lines), p.amount, p.next, day, plus(day, b.days), p.id, p.auto && reaches(env) ? 1 : 0, hex(16), at, p.id, p.next, p.id, p.next.slice(0, 7)),
      db.prepare("UPDATE plans SET next=? WHERE id=? AND next=?").bind(nextDay(p.next, "month", +p.start.slice(8)), p.id, p.next));
    sites.add(p.site);
  }
  if (run.length) await db.batch(run);       // all of it or none of it
  await sendPlans(env, day);
  // Everyone's to-do list shows theirs. The nudge is kept to a few sites to stay inside the 50
  for (const site of [...sites].slice(0, 5)) await tell(env, site, day).catch(e => console.error("plans", String(e)));
}

/* The ones the owner asked us to email, one at a time. Each gets one try: it's crossed off first, so nobody is ever emailed twice. If it fails, it's on the owner's to-do list to send by hand. */
export async function sendPlans(env, day) {
  if (!reaches(env)) return;
  const { results } = await env.DB.prepare("SELECT i.id,i.no,i.lines,i.total,i.due,i.token,c.name,c.email,s.name AS site,COALESCE(NULLIF(s.email,''),(SELECT email FROM members m WHERE m.site=i.site AND m.role='owner' LIMIT 1)) AS reply FROM invoices i JOIN plans p ON p.id=i.plan JOIN customers c ON c.id=i.customer AND c.site=i.site JOIN sites s ON s.slug=i.site WHERE i.mail=1 AND p.auto=1 AND p.off_day IS NULL AND s.crm=1 AND c.email<>'' AND i.sent_day IS NULL AND i.paid_day IS NULL AND i.off_day IS NULL AND i.day>=? ORDER BY i.day,i.no LIMIT ?").bind(plus(day, -14), EMAILS).all(); if (!results.length) return;
  const mine = new Set((await env.DB.batch(results.map(i => env.DB.prepare("UPDATE invoices SET mail=0 WHERE id=? AND mail=1 AND sent_day IS NULL RETURNING id").bind(i.id)))).flatMap(r => r.results.map(x => x.id))), sent = [];
  for (const i of results.filter(i => mine.has(i.id) && isEmail(i.email))) {
    if (sent.length && env.MAIL_MODE === "resend") await new Promise(r => setTimeout(r, GAP));
    const link = `${env.APP_URL}/d/${i.token}`, what = parse(i.lines, [])[0]?.what || "", due = new Date(i.due + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }), hi = i.name.trim().split(/\s+/)[0];
    const ok = await mail(env, i.email, `Invoice ${i.no} from ${i.site}: ${money(i.total)}`, `Hi ${hi},\n\nHere's your invoice for ${what}: ${money(i.total)}, due by ${due}.\n\nSee it, with the bank details: ${link}\n\nAny questions, just reply.\n\n${i.site}`,
      `<p>Hi ${esc(hi)},</p><p>Here's your invoice for ${esc(what)}: <b>${money(i.total)}</b>, due by ${due}.</p>${button(link, "See the invoice")}<p>Any questions, just reply.</p><p>${esc(i.site)}</p>`, { from: i.site, reply: i.reply }).catch(e => { console.error("plan email", String(e)); return false; });
    if (ok) sent.push(i.id);
  }
  if (sent.length) await env.DB.batch(sent.map(id => env.DB.prepare("UPDATE invoices SET sent_day=COALESCE(sent_day,?) WHERE id=?").bind(day, id)));
}

async function tell(env, site, day) {
  const { results } = await env.DB.prepare("SELECT i.id,i.total,i.sent_day,i.mail,c.name FROM invoices i JOIN customers c ON c.id=i.customer AND c.site=i.site WHERE i.site=? AND i.plan IS NOT NULL AND i.day=? AND i.off_day IS NULL ORDER BY i.no").bind(site, day).all(); if (!results.length) return;
  const wait = results.filter(i => !i.sent_day && !i.mail), n = results.length, title = wait.length ? `${wait.length} monthly ${wait.length === 1 ? "invoice is" : "invoices are"} ready to send` : `${n} monthly ${n === 1 ? "invoice" : "invoices"} ${results.some(i => i.mail) ? "on the way" : "sent"}`, link = `${env.APP_URL}/#money`;
  const list = results.slice(0, 20).map(i => `${i.name}: ${money(i.total)}, ${i.sent_day ? "emailed to them" : i.mail ? "going to them by email shortly" : "waiting for you to send it"}`);
  await push(env, site);
  for (const to of await owners(env, site)) await mail(env, to, title, `${list.join("\n")}\n\nOpen the app: ${link}`, `<p style="font-size:30px;font-weight:800;line-height:1.1">${title}</p>${list.map(x => `<p>${esc(x)}</p>`).join("")}${button(link, "Open the app")}`);
}
