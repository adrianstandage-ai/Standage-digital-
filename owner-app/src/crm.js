/* Customers, diary, quotes and invoices. Only the site's own owner gets in: Adrian's support login can't.
   `site` comes from the login. Every read and write names it, so one client can never reach another's records. */
import { json, fail, hex, str, num, parse, body, isEmail, londonDay } from "./util.js";
import { mail, owners, reaches } from "./notify.js";
import { nextDay, plus } from "../public/forecast.js";
const ID = /^[a-f0-9]{16}$/, DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, real = d => DAY.test(d || "") && new Date(d + "T12:00:00Z").toISOString().slice(0, 10) === d;
const pounds = v => Math.round(num(v, 0, 999999) * 100) / 100, REPEATS = ["", "week", "fortnight", "month"], HOW = ["bank", "cash", "card", "other"];
export const digits = p => { p = String(p || "").replace(/[^\d+]/g, ""); return p.startsWith("+") ? p.slice(1) : p.startsWith("00") ? p.slice(2) : p.startsWith("0") ? "44" + p.slice(1) : p; };

function lines(v) {
  const out = (Array.isArray(v) ? v : []).slice(0, 40).map(l => ({ what: str(l?.what, 160), qty: Math.round(num(l?.qty ?? 1, 0, 9999) * 100) / 100, price: pounds(l?.price) })).filter(l => l.what && l.qty > 0);
  return { lines: out, total: Math.round(out.reduce((t, l) => t + Math.round(l.qty * l.price * 100), 0)) / 100 };
}
export const BUSINESS = { legal: "", address: "", bank: "", sort: "", account: "", days: 7, vat: "", company: "" };
function business(v) {
  return { legal: str(v?.legal, 120), address: str(v?.address, 300), bank: str(v?.bank, 80), sort: str(v?.sort, 12).replace(/\D/g, "").slice(0, 6).replace(/(\d\d)(?=\d)/g, "$1-"), account: str(v?.account, 20).replace(/\D/g, "").slice(0, 8), days: Math.round(num(v?.days ?? 7, 0, 60)), vat: str(v?.vat, 20), company: str(v?.company, 20) };
}
export const ready = b => !!(b.legal && b.address && b.bank && b.sort.length === 8 && b.account.length === 8);
export const loadBusiness = async (env, site) => ({ ...BUSINESS, ...parse((await env.DB.prepare("SELECT json FROM business WHERE site=?").bind(site).first())?.json, {}) });

const Q = "id,customer,no,lines,total,note,status,day,sent_day,until,decided_day,decided_by,seen_at,token", J = "id,customer,quote,title,day,time,amount,note,repeat,status,invoice", N = "id,customer,no,bill_to,lines,total,note,supplied,day,due,sent_day,paid_day,how,off_day,seen_at,token,plan", P = "id,customer,quote,what,amount,next,auto,off_day", C = "id,name,phone,email,address,note,source,created_at";
const open = r => ({ ...r, ...(r.lines ? { lines: parse(r.lines, []) } : {}), ...(r.bill_to ? { bill_to: parse(r.bill_to, {}) } : {}) });

export async function everything(env, site) {
  const old = plus(londonDay(), -1100), q = (cols, t, extra) => env.DB.prepare(`SELECT ${cols} FROM ${t} WHERE site=? ${extra}`).bind(site);
  const [c, qu, j, n, e, p] = (await env.DB.batch([q(C, "customers", "ORDER BY name COLLATE NOCASE LIMIT 5000"), q(Q, "quotes", "ORDER BY no DESC LIMIT 2000"),
    env.DB.prepare(`SELECT ${J} FROM jobs WHERE site=? AND (day='' OR day>=?) ORDER BY day,time LIMIT 6000`).bind(site, old), q(N, "invoices", "ORDER BY no DESC LIMIT 5000"), q("id,customer", "enquiries", "AND customer IS NOT NULL"), q(P, "plans", "ORDER BY next LIMIT 2000")])).map(r => r.results);
  return { customers: c, quotes: qu.map(open), jobs: j, invoices: n.map(open), plans: p, emails: reaches(env), links: Object.fromEntries(e.map(x => [x.id, x.customer])), business: await loadBusiness(env, site) };
}

/* A quote is agreed, by the customer on their page or by the owner. It becomes a job to book in, and its enquiry counts as won. */
export async function answer(env, site, id, yes, by, shown) {        // shown: the lines and total the customer was looking at
  const day = londonDay(), at = new Date().toISOString();
  const r = await env.DB.prepare("UPDATE quotes SET status=?,decided_day=?,decided_by=?,sent_day=COALESCE(sent_day,?) WHERE id=? AND site=? AND status IN ('draft','sent') AND (? IS NULL OR (lines=? AND total=?)) RETURNING customer,lines,total").bind(yes ? "yes" : "no", day, by, day, id, site, shown?.lines ?? null, shown?.lines ?? null, shown?.total ?? null).first();
  if (!r) return null;
  if (yes) {
    const l = parse(r.lines, []), title = l.length === 1 ? l[0].what : `${l[0]?.what || "Job"} and ${l.length - 1} more`;
    await env.DB.batch([
      env.DB.prepare("INSERT OR IGNORE INTO jobs(id,site,customer,quote,title,amount,created_at) VALUES(?,?,?,?,?,?,?)").bind(hex(8), site, r.customer, id, title, r.total, at),
      env.DB.prepare("UPDATE enquiries SET status='won',value=?,closed_day=?,replied_at=COALESCE(replied_at,?),read_at=COALESCE(read_at,?) WHERE id=(SELECT id FROM enquiries WHERE site=? AND customer=? AND status IN ('new','replied') ORDER BY created_at DESC LIMIT 1)").bind(r.total, day, at, at, site, r.customer)
    ]);
  }
  return r;
}

export async function handleCrm(request, env, site, email) {
  const db = env.DB, day = londonDay(), at = new Date().toISOString();
  if (request.method === "GET") return json({ ok: true, ...(await everything(env, site)) });
  const d = await body(request, 40000); if (!d) return fail("format");
  const id = ID.test(d.id || "") ? d.id : "", one = (t, cols, i = id) => i ? db.prepare(`SELECT ${cols} FROM ${t} WHERE id=? AND site=?`).bind(i, site).first() : null;
  const back = async (k, t, cols, i, extra = {}) => json({ ok: true, [k]: open(await one(t, cols, i)), ...extra });
  const customer = ID.test(d.customer || "") ? await one("customers", C, d.customer) : null;
  const full = async (t, max) => (await db.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE site=?`).bind(site).first()).n >= max;
  // the next number is worked out inside the insert, so two taps at once can't share one
  const next = t => `(SELECT COALESCE(MAX(no),${t === "quotes" ? 0 : 1000})+1 FROM ${t} WHERE site=?)`;

  switch (d.op) {   // each one checks its input, then writes only rows of this site
    case "customer.save": {
      const c = { name: str(d.item?.name, 100), phone: str(d.item?.phone, 40), email: str(d.item?.email, 190).toLowerCase(), address: str(d.item?.address, 300), note: str(d.item?.note, 3000) };
      if (!c.name) return fail("name"); if (c.email && !isEmail(c.email)) return fail("email");
      if (id) { const r = await db.prepare("UPDATE customers SET name=?,phone=?,email=?,address=?,note=? WHERE id=? AND site=? RETURNING id").bind(c.name, c.phone, c.email, c.address, c.note, id, site).first(); return r ? back("customer", "customers", C, id) : fail("id", 404); }
      if (await full("customers", 5000)) return fail("full", 409);
      const n = hex(8); await db.prepare(`INSERT INTO customers(id,site,name,phone,email,address,note,source,created_at) VALUES(?,?,?,?,?,?,?,'added',?)`).bind(n, site, c.name, c.phone, c.email, c.address, c.note, at).run();
      return back("customer", "customers", C, n);
    }
    case "customer.from": {               // someone from the website: matched by phone or email, or added
      const e = await one("enquiries", "id,name,phone,email,source,message,customer"); if (!e) return fail("id", 404);
      const { results } = await db.prepare(`SELECT ${C} FROM customers WHERE site=?`).bind(site).all(), p = digits(e.phone), m = String(e.email || "").toLowerCase();
      let c = results.find(x => x.id === e.customer) || results.find(x => (p.length > 7 && digits(x.phone) === p) || (m && x.email === m));
      if (!c) { if (results.length >= 5000) return fail("full", 409); c = { id: hex(8), name: e.name, phone: e.phone || "", email: m, address: "", note: str(/^Business: .+$/m.exec(e.message || "")?.[0], 100), source: e.source || "direct", created_at: at }; await db.prepare("INSERT INTO customers(id,site,name,phone,email,address,note,source,created_at) VALUES(?,?,?,?,?,'',?,?,?)").bind(c.id, site, c.name, c.phone, c.email, c.note, c.source, at).run(); }
      await db.prepare("UPDATE enquiries SET customer=? WHERE id=? AND site=?").bind(c.id, e.id, site).run();
      return json({ ok: true, customer: c });
    }
    case "customer.forget": {             // invoices stay, because tax records have to
      if (!(await one("customers", "id"))) return fail("id", 404);
      await db.batch([db.prepare("DELETE FROM customers WHERE id=? AND site=?").bind(id, site), db.prepare("DELETE FROM quotes WHERE customer=? AND site=?").bind(id, site), db.prepare("DELETE FROM plans WHERE customer=? AND site=?").bind(id, site), db.prepare("DELETE FROM jobs WHERE customer=? AND site=?").bind(id, site), db.prepare("DELETE FROM enquiries WHERE customer=? AND site=?").bind(id, site)]);
      return json({ ok: true });
    }
    case "quote.save": {
      const l = lines(d.lines); if (!l.lines.length) return fail("lines");
      const until = real(d.until) && d.until >= day ? d.until : plus(day, 30), note = str(d.note, 1000), L = JSON.stringify(l.lines);
      if (id) { const r = await db.prepare("UPDATE quotes SET lines=?,total=?,note=?,until=? WHERE id=? AND site=? AND status IN ('draft','sent') RETURNING id").bind(L, l.total, note, until, id, site).first(); return r ? back("quote", "quotes", Q, id) : fail("closed", 409); }
      if (!customer) return fail("customer"); if (await full("quotes", 2000)) return fail("full", 409);
      const n = hex(8); await db.prepare(`INSERT INTO quotes(id,site,customer,no,lines,total,note,day,until,token,created_at) VALUES(?,?,?,${next("quotes")},?,?,?,?,?,?,?)`).bind(n, site, customer.id, site, L, l.total, note, day, until, hex(16), at).run();
      return back("quote", "quotes", Q, n);
    }
    case "quote.sent": {
      const r = await db.prepare("UPDATE quotes SET status='sent',sent_day=? WHERE id=? AND site=? AND status IN ('draft','sent') RETURNING customer").bind(day, id, site).first(); if (!r) return fail("closed", 409);
      await db.prepare("UPDATE enquiries SET status='replied',replied_at=COALESCE(replied_at,?),read_at=COALESCE(read_at,?) WHERE site=? AND customer=? AND status='new'").bind(at, at, site, r.customer).run();
      return back("quote", "quotes", Q, id);
    }
    case "quote.answer": return (await answer(env, site, id, !!d.yes, "you")) ? json({ ok: true, ...(await everything(env, site)) }) : fail("closed", 409);
    case "quote.delete": { const r = await db.prepare("DELETE FROM quotes WHERE id=? AND site=? AND status<>'yes' RETURNING id").bind(id, site).first(); return r ? json({ ok: true }) : fail("closed", 409); }
    case "job.save": {
      const i = d.item || {}, j = { title: str(i.title, 120), day: real(i.day) ? i.day : "", time: /^([01]\d|2[0-3]):[0-5]\d$/.test(i.time || "") ? i.time : "", amount: pounds(i.amount), note: str(i.note, 1000), repeat: REPEATS.includes(i.repeat) ? i.repeat : "" };
      if (!j.title) return fail("title"); if (!j.day) j.repeat = "";
      if (id) { const r = await db.prepare("UPDATE jobs SET title=?,day=?,time=?,amount=?,note=?,repeat=? WHERE id=? AND site=? RETURNING id").bind(j.title, j.day, j.time, j.amount, j.note, j.repeat, id, site).first(); return r ? back("job", "jobs", J, id) : fail("id", 404); }
      if (!customer) return fail("customer"); if (await full("jobs", 20000)) return fail("full", 409);
      const n = hex(8); await db.prepare("INSERT INTO jobs(id,site,customer,title,day,time,amount,note,repeat,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)").bind(n, site, customer.id, j.title, j.day, j.time, j.amount, j.note, j.repeat, at).run();
      return back("job", "jobs", J, n);
    }
    case "job.done": {
      const j = await one("jobs", J); if (!j) return fail("id", 404);
      if (!d.done) {                      // undo: the next visit it booked goes too, unless that one has moved on
        if (j.invoice) return fail("closed", 409);
        await db.batch([db.prepare("DELETE FROM jobs WHERE after=? AND site=? AND status='booked'").bind(id, site), db.prepare("UPDATE jobs SET status='booked' WHERE id=? AND site=?").bind(id, site)]);
      } else {
        const q = [db.prepare("UPDATE jobs SET status='done',day=CASE WHEN day='' OR day>? THEN ? ELSE day END WHERE id=? AND site=?").bind(day, day, id, site)];
        if (j.repeat && j.day) { let n = nextDay(j.day, j.repeat); while (n < day) n = nextDay(n, j.repeat); q.push(db.prepare("INSERT OR IGNORE INTO jobs(id,site,customer,title,day,time,amount,note,repeat,after,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)").bind(hex(8), site, j.customer, j.title, n, j.time, j.amount, j.note, j.repeat, id, at)); }
        await db.batch(q);
      }
      return json({ ok: true, jobs: (await everything(env, site)).jobs });
    }
    case "job.delete": { const r = await db.prepare("DELETE FROM jobs WHERE id=? AND site=? AND invoice IS NULL RETURNING id").bind(id, site).first(); return r ? json({ ok: true }) : fail("closed", 409); }
    case "invoice.make": {
      const l = lines(d.lines); if (!l.lines.length || !l.total) return fail("lines"); if (!customer) return fail("customer");
      const b = await loadBusiness(env, site); if (!d.paid && !ready(b)) return fail("business", 409);
      const jobs = [...new Set(Array.isArray(d.jobs) ? d.jobs : [])].filter(x => ID.test(x)).slice(0, 40);
      if (jobs.length) { const { results } = await db.prepare(`SELECT id FROM jobs WHERE site=? AND customer=? AND invoice IS NULL AND id IN (${jobs.map(() => "?").join(",")})`).bind(site, customer.id, ...jobs).all(); if (results.length !== jobs.length) return fail("invoiced", 409); }
      if (await full("invoices", 20000)) return fail("full", 409);
      const n = hex(8), supplied = real(d.supplied) ? d.supplied : day;
      await db.batch([db.prepare(`INSERT INTO invoices(id,site,customer,no,bill_to,lines,total,note,supplied,day,due,paid_day,how,token,created_at) VALUES(?,?,?,${next("invoices")},?,?,?,?,?,?,?,?,?,?,?)`).bind(n, site, customer.id, site, JSON.stringify({ name: customer.name, address: customer.address }), JSON.stringify(l.lines), l.total, str(d.note, 1000), supplied, day, plus(day, b.days), d.paid ? day : null, d.paid ? (HOW.includes(d.how) ? d.how : "other") : null, hex(16), at),
        ...jobs.map(j => db.prepare("UPDATE jobs SET invoice=? WHERE id=? AND site=? AND invoice IS NULL").bind(n, j, site))]);
      return back("invoice", "invoices", N, n);
    }
    case "invoice.sent": { const r = await db.prepare("UPDATE invoices SET sent_day=COALESCE(sent_day,?) WHERE id=? AND site=? AND off_day IS NULL RETURNING id").bind(day, id, site).first(); return r ? back("invoice", "invoices", N, id) : fail("closed", 409); }
    case "invoice.paid": { const p = d.paid ? (real(d.day) && d.day <= day ? d.day : day) : null; const r = await db.prepare("UPDATE invoices SET paid_day=?,how=? WHERE id=? AND site=? AND off_day IS NULL RETURNING id").bind(p, p ? (HOW.includes(d.how) ? d.how : "other") : null, id, site).first(); return r ? back("invoice", "invoices", N, id) : fail("closed", 409); }
    case "invoice.cancel": {              // never deleted: the numbers have to run without gaps
      const r = await db.prepare("UPDATE invoices SET off_day=? WHERE id=? AND site=? AND off_day IS NULL AND paid_day IS NULL RETURNING id").bind(day, id, site).first(); if (!r) return fail("closed", 409);
      await db.prepare("UPDATE jobs SET invoice=NULL WHERE invoice=? AND site=?").bind(id, site).run(); return back("invoice", "invoices", N, id);
    }
    case "plan.save": {                   // a monthly invoice that raises itself. auto only if it can really reach them
      const i = d.item || {}, x = { what: str(i.what, 120), amount: pounds(i.amount), next: real(i.next) ? i.next : "" }, was = id ? await one("plans", "id,customer,next,off_day") : null;
      if (id && (!was || was.off_day)) return fail("closed", 409);
      if (!x.what) return fail("what"); if (!x.amount) return fail("amount"); if (!x.next || (x.next <= day && x.next !== was?.next) || x.next > plus(day, 400)) return fail("next");
      if (was && x.next !== was.next && await db.prepare("SELECT 1 AS n FROM invoices WHERE plan=? AND site=? AND substr(supplied,1,7)=?").bind(id, site, x.next.slice(0, 7)).first()) return fail("billed", 409);      // that month already has its invoice
      const c = was ? await one("customers", C, was.customer) : customer; if (!c) return fail("customer"); if (!ready(await loadBusiness(env, site))) return fail("business", 409);
      const auto = i.auto && reaches(env) && isEmail(c.email) ? 1 : 0;
      if (was) { await db.prepare("UPDATE plans SET what=?,amount=?,start=CASE WHEN next=? THEN start ELSE ? END,next=?,auto=? WHERE id=? AND site=? AND off_day IS NULL").bind(x.what, x.amount, x.next, x.next, x.next, auto, id, site).run(); return back("plan", "plans", P, id); }
      if (await full("plans", 2000)) return fail("full", 409);
      const quote = ID.test(d.quote || "") && (await db.prepare("SELECT id FROM quotes WHERE id=? AND site=? AND customer=? AND status='yes'").bind(d.quote, site, c.id).first()) ? d.quote : null, n = hex(8);
      const r = await db.prepare("INSERT OR IGNORE INTO plans(id,site,customer,quote,what,amount,start,next,auto,created_at) VALUES(?,?,?,?,?,?,?,?,?,?) RETURNING id").bind(n, site, c.id, quote, x.what, x.amount, x.next, x.next, auto, at).first();
      return r ? back("plan", "plans", P, n) : fail("closed", 409);
    }
    case "plan.stop": { const r = await db.prepare("UPDATE plans SET off_day=? WHERE id=? AND site=? AND off_day IS NULL RETURNING id").bind(day, id, site).first(); return r ? back("plan", "plans", P, id) : fail("closed", 409); }
    case "business.save": {
      const b = business(d.item), was = await loadBusiness(env, site); await db.prepare("INSERT INTO business(site,json,updated_at,updated_by) VALUES(?,?,?,?) ON CONFLICT(site) DO UPDATE SET json=excluded.json,updated_at=excluded.updated_at,updated_by=excluded.updated_by").bind(site, JSON.stringify(b), at, email).run();
      if (was.account && (was.sort !== b.sort || was.account !== b.account || was.bank !== b.bank)) {      // so nobody can quietly send customers' money somewhere else
        const text = `The bank details on your invoices were just changed. The account number now ends in ${b.account.slice(-4) || "nothing"}.\n\nIf that was you, there's nothing to do. If it wasn't, message Adrian straight away and don't send any invoices.`;
        for (const to of await owners(env, site)) await mail(env, to, "Your bank details were changed", text, text.split("\n\n").map(x => `<p>${x}</p>`).join("")).catch(e => console.error("bank email", String(e)));
      }
      return json({ ok: true, business: b });
    }
  }
  return fail("op");
}
