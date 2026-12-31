// node --test     Runs the real server code against a real SQLite database in memory.
import { test, before } from "node:test"; import assert from "node:assert/strict"; import { DatabaseSync } from "node:sqlite"; import { readFileSync, readdirSync } from "node:fs";
import { d1 } from "../demo/d1.js"; import worker from "../src/worker.js"; import { report } from "../src/report.js"; import { londonDay, network } from "../src/util.js";
const APP = "https://app.test", SITE = "https://lark.test", env = { APP_URL: APP, MAIL_MODE: "log", SALT: "test" }, mails = [], jobs = [], files = new Map();
const ctx = { waitUntil: p => jobs.push(p) }, log = console.log;
console.log = s => String(s).startsWith("MAIL") ? mails.push(s) : log(s);
const settle = async () => { while (jobs.length) await jobs.pop(); };
const call = async (path, o = {}) => { const h = { "cf-connecting-ip": o.ip || "1.1.1.1", ...(o.cookie ? { cookie: o.cookie } : {}), ...(o.site ? { "x-site": o.site } : {}), ...o.headers };
  if (o.body !== undefined) { h["content-type"] ||= "application/json"; if (path.startsWith("/api/")) h["x-sd"] ??= "1"; }
  const r = await worker.fetch(new Request(APP + path, { method: o.method || (o.body !== undefined ? "POST" : "GET"), headers: h, body: o.body === undefined ? undefined : typeof o.body === "string" ? o.body : JSON.stringify(o.body) }), env, ctx); await settle();
  return { status: r.status, headers: r.headers, json: await r.clone().json().catch(() => null), text: await r.text() }; };
const ask = (site, body, o = {}) => call(`/p/${site}/enquiry`, { body, headers: { origin: SITE }, ...o });
async function login(email, ip) { mails.length = 0; await call("/api/login", { body: { email }, ip }); const code = mails[0].match(/(\d{8}) is your/)[1]; const r = await call("/api/code", { body: { email, code }, ip }); assert.equal(r.status, 200); return r.headers.getSetCookie()[0].split(";")[0]; }
const cron = h => worker.scheduled({ scheduledTime: Date.UTC(2027, 0, 1, h) }, env);
let db, ann, bob, ade;
before(async () => {
  db = new DatabaseSync(":memory:"); for (const f of readdirSync(new URL("../migrations/", import.meta.url)).sort()) db.exec(readFileSync(new URL("../migrations/" + f, import.meta.url), "utf8"));
  env.DB = d1((s, a) => { if (/^(BEGIN|COMMIT|ROLLBACK)/.test(s)) { db.exec(s); return []; } return db.prepare(s).all(...a); });
  env.MEDIA = { put: async (k, b, o) => files.set(k, { b: new Uint8Array(await new Response(b).arrayBuffer()), o }), delete: async k => files.delete(k), head: async k => files.has(k) ? { size: files.get(k).b.length } : null, get: async (k, o) => { const f = files.get(k); return f ? { size: f.b.length, body: o?.range ? f.b.slice(o.range.offset, o.range.offset + o.range.length) : f.b } : null; } };
  for (const s of ["lark", "other"]) db.prepare("INSERT INTO sites(slug,name,url,origins,created_at) VALUES(?,?,?,?,?)").run(s, s, SITE, JSON.stringify([SITE]), "2026-01-01");
  for (const m of [["ann@x.com", "lark", "owner"], ["bob@x.com", "other", "owner"], ["ade@x.com", "lark", "support"], ["ade@x.com", "other", "support"]]) db.prepare("INSERT INTO members(email,site,role) VALUES(?,?,?)").run(...m);
  ann = await login("ann@x.com", "2.0.0.1"); bob = await login("bob@x.com", "2.0.0.2"); ade = await login("ade@x.com", "2.0.0.3");
});
test("login: strangers get the same answer and no email; wrong, reused and guessed codes fail", async () => {
  mails.length = 0; const a = await call("/api/login", { body: { email: "nobody@x.com" }, ip: "3.1" }); assert.deepEqual(a.json, { ok: true }); assert.equal(mails.length, 0);
  await call("/api/login", { body: { email: "ann@x.com" }, ip: "3.2" }); const code = mails[0].match(/(\d{8}) is your/)[1], bad = code === "00000000" ? "11111111" : "00000000";
  assert.equal((await call("/api/code", { body: { email: "bob@x.com", code }, ip: "3.2" })).status, 400);           // someone else's code
  for (let i = 0; i < 5; i++) assert.equal((await call("/api/code", { body: { email: "ann@x.com", code: bad }, ip: "3.2" })).status, 400);
  assert.equal((await call("/api/code", { body: { email: "ann@x.com", code }, ip: "3.2" })).status, 400);          // locked after 5
  mails.length = 0; await call("/api/login", { body: { email: "ann@x.com" }, ip: "3.3" }); const link = mails[0].match(/verify\?t=([a-f0-9]{64})/)[1];
  assert.equal((await call("/api/verify?t=" + link)).status, 200);                                                   // a scanner opening it doesn't use it up
  const form = () => call("/api/verify", { body: "t=" + link, headers: { "content-type": "application/x-www-form-urlencoded", origin: APP } });
  assert.equal((await form()).status, 303); assert.equal((await form()).status, 200);                                // second time: "used" page, no session
});
test("login: patient guessing from many addresses is stopped, the emailed link still works", async () => {
  db.prepare("INSERT INTO members(email,site,role) VALUES('cat@x.com','other','support')").run();
  const t = Date.now; let clock = t(); Date.now = () => clock;
  try {
    let link, last; for (let i = 0; i < 6; i++) { mails.length = 0; await call("/api/login", { body: { email: "cat@x.com" }, ip: "4." + i }); link = mails[0].match(/verify\?t=([a-f0-9]{64})/)[1]; for (let k = 0; k < 5; k++) last = await call("/api/code", { body: { email: "cat@x.com", code: "00000000" }, ip: `5.${i}.${k}` }); clock += 901e3; }
    assert.equal(last.status, 429);
    mails.length = 0; await call("/api/login", { body: { email: "cat@x.com" }, ip: "4.9" }); link = mails[0].match(/verify\?t=([a-f0-9]{64})/)[1];
    assert.equal((await call("/api/verify", { body: "t=" + link, headers: { "content-type": "application/x-www-form-urlencoded", origin: APP } })).status, 303);
  } finally { Date.now = t; }
});
test("login: a stranger using up the allowance can't lock out a phone that has logged in before", async () => {
  db.prepare("INSERT INTO members(email,site,role) VALUES('dee@x.com','other','support')").run(); const real = Date.now; let clock = real(); Date.now = () => clock;
  try {
    const codeIn = () => mails[0].match(/(\d{8}) is your/)[1], bad = async (n, ip) => { let r; for (let i = 0; i < n; i++) r = await call("/api/login", { body: { email: "dee@x.com" }, ip: ip + i }); return r; };
    mails.length = 0; await call("/api/login", { body: { email: "dee@x.com" }, ip: "6.1" }); const first = codeIn();
    await call("/api/login", { body: { email: "dee@x.com" }, ip: "6.2" }); assert.equal(mails.length, 1);                             // under a minute: the first code is left alone
    const r = await call("/api/code", { body: { email: "dee@x.com", code: first }, ip: "6.1" }); const known = r.headers.getSetCookie().find(c => c.startsWith("sd_known=")).split(";")[0];
    for (let i = 0; i < 6; i++) { clock += 901e3; await bad(4, "7." + i); } assert.equal((await bad(1, "8.")).status, 429);        // the day's allowance is gone for strangers
    mails.length = 0; assert.equal((await call("/api/login", { body: { email: "dee@x.com" }, ip: "6.3", cookie: known })).status, 200); const mine = codeIn();
    assert.equal((await call("/api/code", { body: { email: "dee@x.com", code: mine }, ip: "9.9" })).status, 400);                    // that code only works on the known phone
    assert.equal((await call("/api/code", { body: { email: "dee@x.com", code: mine }, ip: "6.3", cookie: known })).status, 200);
    assert.equal((await call("/api/login", { body: { email: "dee@x.com" }, ip: "6.4", cookie: "sd_known=" + "a".repeat(64) })).status, 429);
  } finally { Date.now = real; }
});
test("login: the link page names the account and can't be framed; no SALT, no logins", async () => {
  mails.length = 0; await call("/api/login", { body: { email: "ade@x.com" }, ip: "3.5" }); const link = mails[0].match(/https:\/\/app\.test(\/api\/verify\?t=[a-f0-9]{64})/)[1], r = await call(link);
  assert.match(r.text, /ade@x\.com/); assert.match(r.headers.get("content-security-policy"), /frame-ancestors 'none'/); assert.equal(r.headers.get("x-content-type-options"), "nosniff");
  delete env.SALT; try { for (const p of ["login", "code"]) assert.equal((await call("/api/" + p, { body: { email: "ade@x.com", code: "12345678" }, ip: "3.6" })).status, 503); } finally { env.SALT = "test"; }
});
test("log out everywhere ends every session for that person only", async () => {
  db.prepare("INSERT INTO members(email,site,role) VALUES('eve@x.com','other','support')").run(); const real = Date.now, a = await login("eve@x.com", "3.7"); Date.now = () => real() + 61e3;
  try { const b = await login("eve@x.com", "3.8"); await call("/api/logout", { body: { all: true }, cookie: a }); for (const c of [a, b]) assert.equal((await call("/api/me", { cookie: c })).status, 401); assert.equal((await call("/api/me", { cookie: bob })).status, 200); } finally { Date.now = real; }
});
test("one IPv6 home counts as one visitor", () => { assert.equal(network("2a00:23c6:1:2:aaaa:bbbb:cccc:1"), network("2a00:23c6:1:2::9")); assert.notEqual(network("2a00:23c6:1:3::9"), network("2a00:23c6:1:2::9")); assert.equal(network("::1"), "0:0:0:0"); assert.equal(network("1.2.3.4"), "1.2.3.4"); });
test("the database holds no usable codes or sessions", () => { const tok = ann.split("=")[1]; for (const t of ["sessions", "logins"]) assert.ok(!JSON.stringify(db.prepare("SELECT * FROM " + t).all()).includes(tok)); });
test("no login, no data; other sites and other origins are refused", async () => {
  assert.equal((await call("/api/me")).status, 401); assert.equal((await call("/api/me", { cookie: ann, site: "other" })).status, 403);
  assert.equal((await call("/api/content", { cookie: ann, body: { key: "notice", value: {} }, headers: { origin: "https://evil.test" } })).status, 403);
  assert.equal((await call("/api/content", { cookie: ann, body: { key: "notice", value: {} }, headers: { "x-sd": "" } })).status, 403);
  assert.equal((await ask("lark", { name: "X", phone: "07700900001" }, { headers: { origin: "https://evil.test" } })).status, 403);
  assert.equal((await ask("nope", { name: "X", phone: "07700900001" })).status, 404);
});
test("an enquiry reaches its owner only, and can be replied to, won, noted and deleted", async () => {
  mails.length = 0;
  assert.equal((await ask("lark", { name: "Priya <b>", phone: "07700 900123", message: "Hi", quoted: 64, source: "google" })).json.ok, true);
  assert.equal(mails.length, 1); assert.match(mails[0], /ann@x\.com/);
  const e = (await call("/api/me", { cookie: ann })).json.enquiries[0]; assert.equal(e.status, "new");
  assert.equal((await call("/api/me", { cookie: bob })).json.enquiries.length, 0);
  for (const op of [{ op: "read" }, { op: "delete" }, { op: "status", status: "won", value: 9 }]) assert.equal((await call("/api/enquiry", { cookie: bob, body: { id: e.id, ...op } })).status, 404);
  let r = await call("/api/enquiry", { cookie: ann, body: { id: e.id, op: "status", status: "replied" } }); assert.ok(r.json.item.replied_at);
  r = await call("/api/enquiry", { cookie: ann, body: { id: e.id, op: "status", status: "won", value: 64 } }); assert.equal(r.json.item.value, 64);
  const rep = (await call("/api/report", { cookie: ann })).json; assert.equal(rep.cur.won, 1); assert.equal(rep.cur.value, 64); assert.equal(rep.cur.enquiries, 1);
  r = await call("/api/enquiry", { cookie: ann, body: { id: e.id, op: "status", status: "new" } }); assert.equal(r.json.item.value, null); assert.equal(r.json.item.replied_at, null);
  assert.equal((await call("/api/enquiry", { cookie: ann, body: { id: e.id, op: "delete" } })).json.ok, true);
  assert.equal((await call("/api/me", { cookie: ann })).json.enquiries.length, 0);
});
test("enquiries need a way to reply; robots and floods are stopped", async () => {
  assert.equal((await ask("other", { name: "A" }, { ip: "4" })).json.error, "contact"); assert.equal((await ask("other", { name: "A", email: "nope" }, { ip: "4" })).json.error, "email");
  assert.equal((await ask("other", { name: "Bot", phone: "07700900001", website: "http://spam" }, { ip: "4" })).json.ok, true);
  assert.equal((await call("/api/me", { cookie: bob })).json.enquiries.length, 0);
  let last; for (let i = 0; i < 9; i++) last = await ask("other", { name: "A", phone: "07700900001" }, { ip: "5" }); assert.equal(last.status, 429);
});
test("prices, hours and notice: checked, published, undone", async () => {
  const save = (key, value) => call("/api/content", { cookie: ann, body: { key, value } }), pub = async () => (await call("/p/lark/site")).json;
  await save("prices", { items: [{ name: "Deep clean", amount: "23.456" }, { name: "Deep clean", amount: -5 }, { name: "Secret", amount: 1, hidden: true }, { name: "" }] });
  assert.deepEqual((await pub()).prices.map(p => [p.id, p.amount]), [["deep-clean", 23.46], ["deep-clean-2", 0]]);
  await save("prices", { items: [] }); assert.equal((await pub()).prices.length, 0);
  assert.equal((await call("/api/content", { cookie: ann, body: { key: "prices", undo: true } })).json.value.items.length, 3);
  assert.equal((await save("hours", { week: [1, 2] })).status, 400); assert.equal((await save("theme", {})).status, 400);
  await save("hours", { week: [[480, 1080], null, [600, 500], null, null, null, null], special: [{ date: "2027-01-01", label: "New Year's Day" }, { date: "bad" }] });
  const h = (await pub()).hours; assert.deepEqual(h.week.slice(0, 3), [[480, 1080], null, null]); assert.equal(h.special.length, 1);
  await save("notice", { text: "Shut", on: true, until: londonDay(Date.now() - 864e5) }); assert.equal((await pub()).notice, "");
  await save("notice", { text: "Shut", on: true, until: londonDay() }); assert.equal((await pub()).notice, "Shut");
  assert.equal((await call("/p/other/site")).json.prices.length, 0);
});
test("reviews stay off the site until approved, and only by their owner", async () => {
  await call("/p/lark/review", { headers: { origin: SITE }, body: { name: "Jo", stars: 5, text: "Lovely" } });
  assert.equal((await call("/p/lark/site")).json.reviews.length, 0); const id = (await call("/api/me", { cookie: ann })).json.reviews[0].id;
  assert.equal((await call("/api/review", { cookie: bob, body: { id, status: "live" } })).status, 404);
  await call("/api/review", { cookie: ann, body: { id, status: "live" } }); assert.equal((await call("/p/lark/site")).json.reviews.length, 1);
});
test("photos: right types only, served in parts, removed for good", async () => {
  const up = (ct, cookie = ann) => call("/api/photo?caption=Oven&w=10&h=10", { method: "PUT", cookie, body: "abcdef", headers: { "content-type": ct, "content-length": "6", "x-sd": "1" } });
  assert.equal((await up("text/html")).status, 415); const it = (await up("image/jpeg")).json.item, path = new URL(it.url).pathname;
  assert.equal((await call(path)).text, "abcdef"); const part = await call(path, { headers: { range: "bytes=1-2" } }); assert.equal(part.status, 206); assert.equal(part.text, "bc");
  assert.equal((await call("/api/photo", { cookie: bob, body: { id: it.id, op: "delete" } })).status, 404);
  await call("/api/photo", { cookie: ann, body: { id: it.id, op: "delete" } }); assert.equal((await call(path)).status, 404); assert.equal(files.size, 0);
});
test("only Adrian writes the work log; alerts only go to real phone services", async () => {
  assert.equal((await call("/api/work", { cookie: ann, body: { text: "x" } })).status, 403); assert.equal((await call("/api/work", { cookie: ade, site: "lark", body: { text: "Added photos" } })).status, 200);
  assert.equal((await call("/api/push", { cookie: ann, body: { endpoint: "https://evil.test/x" } })).status, 400); assert.equal((await call("/api/push", { cookie: ann, body: { endpoint: "https://fcm.googleapis.com/fcm/send/x" } })).status, 200);
});
test("visits are counted; an unfinished month is compared like for like", async () => {
  for (let i = 0; i < 3; i++) await call("/p/lark/hit", { headers: { origin: SITE, "user-agent": "Phone" }, body: { visit: 1, source: "google" } });
  await call("/p/lark/hit", { headers: { origin: SITE, "user-agent": "Googlebot" }, body: { visit: 1 } });
  const r = await report(env, "lark"); assert.equal(r.cur.visits, 3); assert.equal(r.cur.sources[0].name, "Google"); assert.equal(r.last, null);
  assert.equal((await report(env, "lark", "2099-01")).month, londonDay().slice(0, 7));
});
test("the morning job sends one report a month, never two", async () => {
  const real = Date.now; try { Date.now = () => Date.parse("2026-09-01T08:00:00Z"); db.prepare("INSERT INTO hits VALUES('lark','2026-08-10','visit','all',40)").run(); mails.length = 0;
    await cron(9); await cron(9); assert.equal(mails.length, 1); assert.match(mails[0], /August: how your website did[\s\S]*40 visits/); } finally { Date.now = real; }
});
test("logging out ends the session", async () => { const c = await login("bob@x.com", "9.9"); await call("/api/logout", { cookie: c, body: {} }); assert.equal((await call("/api/me", { cookie: c })).status, 401); });

const crm = (cookie, op, d = {}, o = {}) => call("/api/crm", { cookie, body: { op, ...d }, ...o }), WAITING = { legal: "Ann Lark", address: "1 High Street", bank: "Ann Lark", sort: "112233", account: "12345678", days: 7 };
let cust, q1;
test("crm: off unless switched on, never for the support login, never another site's records", async () => {
  assert.equal((await call("/api/crm", { cookie: ann })).status, 403); db.exec("UPDATE sites SET crm=1");
  assert.equal((await call("/api/crm")).status, 401); assert.equal((await call("/api/crm", { cookie: ade, site: "lark" })).status, 403); assert.equal((await crm(ade, "customer.save", { item: { name: "X" } }, { site: "lark" })).status, 403);
  assert.equal((await call("/api/me", { cookie: ann })).json.site.crm, true); assert.equal((await call("/api/me", { cookie: ade, site: "lark" })).json.site.crm, false);
  cust = (await crm(ann, "customer.save", { item: { name: "Priya", phone: "07700 900111", address: "2 Low Road" } })).json.customer; q1 = (await crm(ann, "quote.save", { customer: cust.id, lines: [{ what: "Deep clean", qty: 2, price: 45.5 }, { what: "Oven", price: 25 }] })).json.quote;
  assert.equal(q1.total, 116); assert.equal(q1.no, 1); assert.equal(q1.lines.length, 2);
  for (const [op, d] of [["customer.save", { id: cust.id, item: { name: "Stolen" } }], ["customer.forget", { id: cust.id }], ["quote.save", { customer: cust.id, lines: [{ what: "a", price: 1 }] }], ["quote.save", { id: q1.id, lines: [{ what: "a", price: 1 }] }], ["quote.sent", { id: q1.id }], ["quote.answer", { id: q1.id, yes: true }], ["quote.delete", { id: q1.id }], ["job.save", { customer: cust.id, item: { title: "a" } }], ["invoice.make", { customer: cust.id, paid: true, lines: [{ what: "a", price: 1 }] }]]) assert.ok((await crm(bob, op, d)).status >= 400, op);
  const b = (await call("/api/crm", { cookie: bob })).json; assert.deepEqual([b.customers, b.quotes, b.jobs, b.invoices].map(x => x.length), [0, 0, 0, 0]);
});
test("crm: an enquiry becomes a customer once, and a quote answered on the customer's page becomes a job", async () => {
  await ask("lark", { name: "Priya N", phone: "+447700900111", message: "again" }, { ip: "8.1" }); const e = (await call("/api/me", { cookie: ann })).json.enquiries.find(x => x.name === "Priya N");
  assert.equal((await crm(ann, "customer.from", { id: e.id })).json.customer.id, cust.id); assert.equal((await crm(bob, "customer.from", { id: e.id })).status, 404);
  await crm(ann, "quote.sent", { id: q1.id }); const at = "/d/" + q1.token, peek = await call(at, { headers: { "user-agent": "WhatsApp/2" } }), seen = () => db.prepare("SELECT seen_at FROM quotes WHERE id=?").get(q1.id).seen_at;
  assert.match(peek.text, /£116/); assert.match(peek.headers.get("content-security-policy"), /frame-ancestors 'none'/); assert.equal(seen(), null); await call(at, { cookie: ann }); assert.equal(seen(), null); await call(at); assert.ok(seen());
  assert.ok(!/900111|Low Road/.test(peek.text)); assert.equal((await call("/d/" + "0".repeat(32))).status, 404); assert.equal((await call(at, { method: "POST", body: "", headers: { origin: "https://evil.test" } })).status, 403);
  mails.length = 0; const yes = saw => call(at, { method: "POST", body: "saw=" + (saw || "old"), headers: { origin: APP, "content-type": "application/x-www-form-urlencoded" } });
  const now = (await call(at)).text.match(/name="saw" value="(\w+)"/)[1]; await yes(); assert.equal(mails.length, 0); for (let i = 0; i < 2; i++) assert.equal((await yes(now)).status, 303);      // a price they haven't seen can't be agreed
  assert.equal(mails.length, 1); assert.match(mails[0], /Priya said yes to £116/); const a = (await call("/api/crm", { cookie: ann })).json; assert.equal(a.quotes[0].status, "yes"); assert.equal(a.jobs.length, 1); assert.equal(a.jobs[0].amount, 116); assert.equal(a.jobs[0].day, "");
  assert.equal((await call("/api/me", { cookie: ann })).json.enquiries.find(x => x.id === e.id).status, "won"); assert.match((await call(at)).text, /You said yes/); assert.equal((await crm(ann, "quote.save", { id: q1.id, lines: [{ what: "a", price: 1 }] })).status, 409); assert.match((await call("/api/alert", { cookie: ann })).json.title, /said yes/);
});
test("crm: repeat jobs book the next visit once, undo takes it back", async () => {
  const today = londonDay(), j = (await crm(ann, "job.save", { customer: cust.id, item: { title: "Weekly", day: today, time: "09:30", amount: 48, repeat: "week" } })).json.job;
  await crm(ann, "job.done", { id: j.id, done: true }); let l = (await crm(ann, "job.done", { id: j.id, done: true })).json.jobs.filter(x => x.title === "Weekly"); assert.equal(l.length, 2); assert.equal(l[1].time, "09:30"); assert.ok(l[1].day > today);
  l = (await crm(ann, "job.done", { id: j.id, done: false })).json.jobs.filter(x => x.title === "Weekly"); assert.equal(l.length, 1); assert.equal(l[0].status, "booked");
});
test("crm: invoices need the owner's details, run in order, can't charge a job twice, and are cancelled, never deleted", async () => {
  const lines = [{ what: "Weekly", price: 48 }], j = (await crm(ann, "job.save", { customer: cust.id, item: { title: "One", day: londonDay(), amount: 48 } })).json.job;
  assert.equal((await crm(ann, "invoice.make", { customer: cust.id, lines })).json.error, "business"); const b = (await crm(ann, "business.save", { item: WAITING })).json.business; assert.equal(b.sort, "11-22-33");
  mails.length = 0; await crm(ann, "business.save", { item: WAITING }); assert.equal(mails.length, 0); await crm(ann, "business.save", { item: { ...WAITING, account: "99998888" } }); assert.equal(mails.length, 1); assert.match(mails[0], /to ann@x.com: Your bank details were changed[^]*8888/); assert.ok(!/99998888/.test(mails[0])); await crm(ann, "business.save", { item: WAITING });
  const i = (await crm(ann, "invoice.make", { customer: cust.id, lines, jobs: [j.id] })).json.invoice; assert.equal(i.no, 1001); assert.equal(i.bill_to.address, "2 Low Road"); assert.equal((await crm(ann, "invoice.make", { customer: cust.id, lines, jobs: [j.id] })).json.error, "invoiced");
  const page = (await call("/d/" + i.token)).text; for (const t of ["11-22-33", "12345678", "1 High Street", "2 Low Road", "1001", "£48"]) assert.ok(page.includes(t), t);
  assert.equal((await crm(ann, "invoice.cancel", { id: i.id })).json.invoice.off_day, londonDay()); assert.match((await call("/d/" + i.token)).text, /nothing to pay/); assert.equal((await crm(ann, "invoice.paid", { id: i.id, paid: true })).status, 409);
  const k = (await crm(ann, "invoice.make", { customer: cust.id, lines, jobs: [j.id], paid: true, how: "cash" })).json.invoice; assert.equal(k.no, 1002); assert.equal(k.paid_day, londonDay()); assert.match((await call("/d/" + k.token)).text, /Receipt/); assert.equal((await crm(bob, "invoice.paid", { id: k.id, paid: false })).status, 409);
});
test("crm: forgetting a customer keeps only the invoices; what customers type can't run as code", async () => {
  const x = (await crm(ann, "customer.save", { item: { name: "<img src=x onerror=alert(1)>" } })).json.customer, q = (await crm(ann, "quote.save", { customer: x.id, note: "<script>1</script>", lines: [{ what: "<b>hi</b>", price: 5 }] })).json.quote, page = (await call("/d/" + q.token)).text; assert.ok(!/<img|<script>1|<b>hi/.test(page));
  await crm(ann, "customer.forget", { id: cust.id }); const a = (await call("/api/crm", { cookie: ann })).json; assert.ok(!a.customers.some(c => c.id === cust.id)); assert.ok(!a.jobs.some(c => c.customer === cust.id)); assert.equal(a.invoices.length, 2); assert.equal((await call("/d/" + q1.token)).status, 404); assert.ok(!(await call("/api/me", { cookie: ann })).json.enquiries.some(e => e.name === "Priya N"));
});

test("pages with a button never hide where it was pressed, or the browser sends \"null\" and we refuse it", async () => {
  mails.length = 0; await call("/api/login", { body: { email: "ann@x.com" }, ip: "9.9.9.9" }); const t = mails[0].match(/verify\?t=(\w+)/)[1]; assert.equal((await call("/api/verify?t=" + t)).headers.get("referrer-policy"), "same-origin");
  assert.equal((await call("/d/" + "0".repeat(32))).headers.get("referrer-policy"), "same-origin");
});
test("the morning tidy-up only takes what's past its time", async () => {
  const d = y => londonDay(Date.now() - y * 365.25 * 864e5), left = t => db.prepare(`SELECT id FROM ${t} WHERE site='other' ORDER BY id`).all().map(r => r.id).join();
  [["a", 1, "sent"], ["b", 3, "sent"], ["c", 3, "yes"], ["e", 8, "yes"]].forEach(([id, y, s], i) => { db.prepare("INSERT INTO quotes(id,site,customer,no,lines,total,status,day,until,token,created_at) VALUES(?,'other','x',?,'[]',1,?,?,?,?,'')").run(id, 900 + i, s, d(y), d(y), "t" + id); db.prepare("INSERT INTO invoices(id,site,customer,no,bill_to,lines,total,supplied,day,due,token,created_at) VALUES(?,'other','x',?,'{}','[]',1,'',?,'',?,'')").run(id, 900 + i, d(y), "t" + id); });
  const had = db.prepare("SELECT COUNT(*) n FROM enquiries").get().n; await cron(8); assert.equal(left("quotes"), "a,c"); assert.equal(left("invoices"), "a,b,c"); assert.equal(db.prepare("SELECT COUNT(*) n FROM enquiries").get().n, had);
});
test("someone from the free draft form keeps their business name when they become a customer", async () => {
  await ask("lark", { name: "Bea", phone: "07700900222", message: "Business: Bea's Bakes\nWants: a website" }, { ip: "8.77" });
  const e = (await call("/api/me", { cookie: ann })).json.enquiries.find(x => x.name === "Bea"), c = (await crm(ann, "customer.from", { id: e.id })).json.customer;
  assert.equal(c.note, "Business: Bea's Bakes");
});
test("monthly invoices: raised once a month, on their day, sent by themselves only if the owner chose that", async () => {
  const real = Date.now, at = d => Date.now = () => Date.parse(d + "T08:00:00Z"), morning = async d => { at(d); mails.length = 0; await cron(8); };
  const bills = id => db.prepare("SELECT no,supplied,day,due,total,sent_day,lines FROM invoices WHERE plan=? ORDER BY supplied").all(id), raw = id => db.prepare("SELECT * FROM plans WHERE id=?").get(id);
  try {
    at("2027-01-20"); ann = await login("ann@x.com", "7.7"); bob = await login("bob@x.com", "7.8"); ade = await login("ade@x.com", "7.9");
    const c = (await crm(ann, "customer.save", { item: { name: "Mia Test", email: "mia@example.test" } })).json.customer, bare = (await crm(ann, "customer.save", { item: { name: "No Email" } })).json.customer;
    const q = (await crm(ann, "quote.save", { customer: c.id, lines: [{ what: "Website", price: 149 }, { what: "Keep it live (first month)", price: 35 }] })).json.quote; await crm(ann, "quote.answer", { id: q.id, yes: true });
    const item = { what: "Keep it live", amount: 35, next: "2027-01-31" }, make = (who, cust, i, more = {}) => crm(who, "plan.save", { customer: cust, item: { ...item, ...i }, ...more });
    for (const [bad, why] of [[{ what: "" }, "what"], [{ amount: 0 }, "amount"], [{ next: "2027-01-20" }, "next"], [{ next: "2027-02-31" }, "next"], [{ next: "2029-01-01" }, "next"]]) assert.equal((await make(ann, c.id, bad)).json.error, why);
    assert.equal((await make(bob, c.id)).json.error, "customer"); assert.equal((await make(ade, c.id)).status, 403);
    const tap = (await make(ann, c.id, {}, { quote: q.id })).json.plan, auto = (await make(ann, c.id, { what: "Chat box", amount: 15, auto: true })).json.plan, none = (await make(ann, bare.id, { auto: true, next: "2027-02-10" })).json.plan;
    assert.equal(tap.auto, 0); assert.equal(auto.auto, 1); assert.equal(none.auto, 0, "nobody to email"); assert.equal((await make(ann, c.id, {}, { quote: q.id })).status, 409, "one per quote");
    for (const op of ["plan.stop", "plan.save"]) assert.notEqual((await crm(bob, op, { id: tap.id, item })).status, 200); assert.equal((await call("/api/crm", { cookie: bob })).json.plans.length, 0);

    await morning("2027-01-30"); assert.equal(bills(tap.id).length, 0);
    await morning("2027-01-31"); const [one] = bills(tap.id), [two] = bills(auto.id); assert.equal(one.total, 35); assert.equal(one.due, "2027-02-07"); assert.equal(one.sent_day, null); assert.match(one.lines, /Keep it live, January 2027/); assert.equal(two.sent_day, "2027-01-31"); assert.notEqual(one.no, two.no);
    const toMia = mails.filter(m => /to mia@/.test(m)); assert.equal(toMia.length, 1); assert.match(toMia[0], /£15[^]*\/d\/[a-f0-9]{32}/); assert.ok(mails.some(m => /to ann@x.com: 1 monthly invoice is ready to send/.test(m)));
    assert.match((await call("/api/alert", { cookie: ann })).json.title + "|monthly", /monthly/);
    await morning("2027-01-31"); assert.equal(bills(tap.id).length, 1, "a second run bills nobody twice"); assert.equal(mails.filter(m => /to mia@|monthly/.test(m)).length, 0);
    await morning("2027-02-28"); await morning("2027-03-31"); assert.deepEqual(bills(tap.id).map(b => b.supplied), ["2027-01-31", "2027-02-28", "2027-03-31"]); assert.equal(raw(tap.id).next, "2027-04-30");

    // a cancelled month stays cancelled; a changed price only touches what comes next; stopped is stopped
    ann = await login("ann@x.com", "7.10"); const mar = (await call("/api/crm", { cookie: ann })).json.invoices.find(i => i.plan === tap.id && i.supplied === "2027-03-31"); await crm(ann, "invoice.cancel", { id: mar.id });
    assert.equal((await crm(ann, "plan.save", { id: tap.id, item: { ...item, amount: 40, next: "2027-04-30" } })).json.plan.amount, 40); await crm(ann, "plan.stop", { id: auto.id });
    await morning("2027-04-30"); assert.deepEqual(bills(tap.id).map(b => b.total), [35, 35, 35, 40]); assert.equal(raw(tap.id).next, "2027-05-31"); assert.equal(bills(auto.id).length, 3); assert.equal((await crm(ann, "plan.save", { id: auto.id, item })).status, 409);

    // while emails only reach Adrian, nothing is marked as sent, and the choice isn't offered
    const got = []; env.MAIL_MODE = "service"; env.MAILER = { send: async m => { got.push(m.to); return { ok: false, error: "recipient" }; } };
    assert.equal((await call("/api/crm", { cookie: ann })).json.emails, false); assert.equal((await crm(ann, "plan.save", { id: tap.id, item: { ...item, next: "2027-05-31", auto: true } })).json.plan.auto, 0);
    db.prepare("UPDATE plans SET auto=1 WHERE id=?").run(tap.id); await morning("2027-05-31"); assert.equal(bills(tap.id).at(-1).sent_day, null); assert.ok(!got.includes("mia@example.test"));

    await crm(ann, "customer.forget", { id: c.id }); assert.equal(raw(tap.id), undefined); assert.equal(bills(tap.id).length, 5, "invoices stay for tax");
  } finally { Date.now = real; env.MAIL_MODE = "log"; delete env.MAILER; }
});
test("monthly invoices: moving the day can't bill a month twice", async () => {
  const real = Date.now, at = d => Date.now = () => Date.parse(d + "T08:00:00Z");
  try {
    at("2027-07-01"); ann = await login("ann@x.com", "8.1"); const c = (await crm(ann, "customer.save", { item: { name: "Moved Day", email: "moved@example.test" } })).json.customer, item = { what: "Hosting", amount: 20, next: "2027-07-02" };
    const p = (await crm(ann, "plan.save", { customer: c.id, item })).json.plan, n = () => db.prepare("SELECT supplied s FROM invoices WHERE plan=? ORDER BY s").all(p.id).map(x => x.s);
    at("2027-07-02"); await cron(8); assert.deepEqual(n(), ["2027-07-02"]);
    assert.equal((await crm(ann, "plan.save", { id: p.id, item: { ...item, next: "2027-07-15" } })).json.error, "billed");
    db.prepare("UPDATE plans SET next='2027-07-15' WHERE id=?").run(p.id); at("2027-07-15"); await cron(8); assert.deepEqual(n(), ["2027-07-02"], "even if the date got through"); assert.equal(db.prepare("SELECT next FROM plans WHERE id=?").get(p.id).next, "2027-08-02");
    assert.throws(() => db.prepare("INSERT INTO invoices(id,site,customer,no,bill_to,lines,total,supplied,day,due,plan,token,created_at) VALUES('dup','lark','c',9999,'{}','[]',1,'2027-07-20','2027-07-20','2027-07-20',?,'dup','x')").run(p.id), /UNIQUE/);
    assert.equal((await crm(ann, "plan.save", { id: p.id, item: { ...item, next: "2027-08-15" } })).status, 200); at("2027-08-15"); await cron(8); assert.deepEqual(n(), ["2027-07-02", "2027-08-15"]);
    await crm(ann, "plan.stop", { id: p.id });
  } finally { Date.now = real; }
});
test("mornings: 40 busy sites stay inside 50 database calls, every email goes once, a failed one waits for the owner", async () => {
  const real = Date.now, DB = env.DB, fetch0 = globalThis.fetch, wait = globalThis.setTimeout, at = d => Date.now = () => Date.parse(d + "T08:00:00Z"); let calls = 0, web = 0, open = 0, most = 0; const got = [], reply = {};
  const count = s => new Proxy(s, { get: (t, k) => ["all", "first", "run", "raw"].includes(k) ? (...a) => { calls++; return t[k](...a); } : k === "bind" ? (...a) => count(t.bind(...a)) : k === "raw_" ? t : t[k] });
  const visit = async h => { calls = web = 0; await cron(h); assert.ok(calls <= 50, `${calls} database calls at ${h}`); assert.ok(web <= 50, `${web} web calls at ${h}`); };
  const biz = JSON.stringify({ legal: "A", address: "B", bank: "C", sort: "00-00-00", account: "00000000", days: 7 });
  try {
    at("2027-10-01");
    for (let i = 0; i < 40; i++) {
      const s = "m" + String(i).padStart(2, "0"); db.prepare("INSERT INTO sites(slug,name,url,email,crm,created_at) VALUES(?,?,?,?,1,'2026-01-01')").run(s, s, SITE, i ? `shop@${s}.test` : null); db.prepare("INSERT INTO members(email,site,role) VALUES(?,?,'owner')").run(`own@${s}.test`, s);
      db.prepare("INSERT INTO business(site,json,updated_at) VALUES(?,?,'x')").run(s, i < 38 ? biz : "{}"); db.prepare("INSERT INTO push_subs(endpoint,site,email,created_at) VALUES(?,?,?,?)").run("https://push.test/" + s, s, `own@${s}.test`, "x");
      db.prepare("INSERT INTO customers(id,site,name,email,created_at) VALUES(?,?,?,?,'x')").run("c" + s, s, "Pat", `pat@${s}.test`); db.prepare("INSERT INTO hits(site,day,kind,name,n) VALUES(?,'2027-09-10','visit','',5)").run(s);
      db.prepare("INSERT INTO enquiries(id,site,name,day,created_at,status) VALUES(?,?,'Q','2027-09-30','2027-09-30T01:00:00Z','new')").run("e" + s, s);
      db.prepare("INSERT INTO plans(id,site,customer,what,amount,start,next,auto,created_at) VALUES(?,?,?,'Care',10,?,?,1,'x')").run("p" + s, s, "c" + s, i < 38 ? "2027-10-01" : "2027-09-01", i < 38 ? "2027-10-01" : "2027-09-01");
    }
    env.DB = { prepare: s => count(DB.prepare(s)), batch: l => { calls++; return DB.batch(l.map(x => x.raw_ || x)); } };
    env.MAIL_MODE = "resend"; env.MAIL_FROM = "Standage Digital <app@example.test>"; env.RESEND_API_KEY = "k"; globalThis.setTimeout = (f, ms) => wait(f, ms === 600 ? 0 : ms);
    globalThis.fetch = async (u, o) => { web++; if (String(u).startsWith("https://push.test")) return new Response("", { status: 201 }); open++; most = Math.max(most, open); await new Promise(r => setImmediate(r)); open--; const m = JSON.parse(o.body), to = m.to[0]; if (to === "pat@m03.test") return new Response("no", { status: 500 }); got.push(`${to} ${m.subject}`); if (/^pat@/.test(to)) reply[to] = m.reply_to; return new Response("{}"); };
    await visit(8); assert.equal(most, 1, "one email at a time"); await visit(9); const pats = () => got.filter(x => x.startsWith("pat@"));
    for (let d = 2; d <= 14; d++) { at("2027-10-" + String(d).padStart(2, "0")); await visit(8); await visit(9); }
    assert.equal(pats().length, 37); assert.equal(new Set(pats()).size, 37); assert.equal(db.prepare("SELECT COUNT(*) n FROM invoices WHERE plan LIKE 'pm%' AND sent_day IS NULL").get().n, 1); assert.equal(db.prepare("SELECT mail FROM invoices WHERE plan='pm03'").get().mail, 0);
    assert.equal(reply["pat@m01.test"], "shop@m01.test"); assert.equal(reply["pat@m00.test"], "own@m00.test");
    const reps = got.filter(x => /how your website did/.test(x)); assert.equal(new Set(reps).size, reps.length); assert.ok(reps.length >= 33, `${reps.length} reports`);
  } finally { Date.now = real; env.DB = DB; env.MAIL_MODE = "log"; globalThis.fetch = fetch0; globalThis.setTimeout = wait; }
});
test("reports: one that didn't go is tried again the next morning, then never again", async () => {
  const real = Date.now, at = d => Date.now = () => Date.parse(d + "T09:00:00Z");
  try {
    db.prepare("UPDATE meta SET value='sent' WHERE key LIKE 'report:%'").run(); db.prepare("INSERT OR IGNORE INTO meta(key,value) SELECT 'report:'||slug||':2027-11','sent' FROM sites WHERE slug<>'m00'").run(); db.prepare("INSERT INTO hits(site,day,kind,name,n) VALUES('m00','2027-11-10','visit','',5)").run();
    let up = false; const got = []; env.MAIL_MODE = "service"; env.MAILER = { send: async m => { if (!up) return { ok: false, error: "down" }; got.push(m.to); return { ok: true }; } };
    at("2027-12-01"); await cron(9); up = true; await cron(9); assert.equal(got.length, 0, "one try a day"); at("2027-12-02"); await cron(9); at("2027-12-03"); await cron(9); assert.deepEqual(got, ["own@m00.test"]);
  } finally { Date.now = real; env.MAIL_MODE = "log"; delete env.MAILER; }
});
test("own jobs and later: the owner's alone, kept to their own site, never the support login's", async () => {
  const task = (cookie, body, site) => call("/api/task", { cookie, body, site }), list = async (cookie, site) => (await call("/api/me", { cookie, site })).json.tasks;
  assert.equal((await task(ade, { op: "add", title: "x" }, "lark")).status, 403);
  const t = (await task(ann, { op: "add", title: "  Order cloths  " })).json.item; assert.equal(t.title, "Order cloths"); assert.equal(t.due, londonDay());
  assert.equal((await task(ann, { op: "add", title: " " })).status, 400);
  for (const op of ["done", "later", "undone"]) assert.equal((await task(bob, { op, id: t.id })).status, 404);        // someone else's job can't be touched
  await task(bob, { op: "delete", id: t.id }); assert.equal((await list(ann)).length, 1); assert.equal((await list(bob)).length, 0);
  assert.equal((await task(ann, { op: "done", id: t.id })).json.item.done, londonDay()); assert.equal((await task(ann, { op: "undone", id: t.id })).json.item.done, null);
  assert.ok((await task(ann, { op: "later", id: t.id })).json.item.due > londonDay());
  assert.ok((await task(ann, { op: "later", id: "x:quote/0011223344556677", days: 5 })).json.item.due > londonDay());
  assert.equal((await task(ann, { op: "done", id: "x:quote/0011223344556677" })).status, 400); assert.equal((await task(ann, { op: "later", id: "../nope" })).status, 400);
  assert.equal((await list(ade, "lark")).length, 0);
});
test("business card: nothing public until the owner turns it on; only what they typed goes on it", async () => {
  const save = (value, cookie = ann, site) => call("/api/content", { cookie, site, body: { key: "card", value } });
  assert.equal((await call("/c/lark")).status, 404); assert.equal((await call("/c/lark.vcf")).status, 404);
  assert.equal((await save({ on: true, name: "Ann", phone: "07700 900001" }, ade, "lark")).status, 403);
  assert.equal((await save({ on: true, name: "Ann" })).status, 400); assert.equal((await save({ on: true, name: "Ann", phone: "07700 900001", email: "nope" })).status, 400);
  assert.equal((await save({ on: true, name: "Ann <b>Lee;", job: "Cleaner", phone: "07700 900001", email: "", line: "Hello,\nworld" })).status, 200);
  const page = await call("/c/lark"); assert.equal(page.status, 200); assert.match(page.text, /Ann &lt;b&gt;Lee;/); assert.doesNotMatch(page.text, /ann@x\.com|<script/); assert.match(page.headers.get("content-security-policy"), /default-src 'none'/);
  const v = await call("/c/lark.vcf"); assert.match(v.headers.get("content-type"), /text\/vcard/); assert.match(v.text, /FN:Ann <b>Lee\\;\r\n/); assert.match(v.text, /TEL;TYPE=CELL:07700 900001/); assert.match(v.text, /NOTE:Hello\\,world|NOTE:Hello\\,\\nworld/);
  assert.match((await call("/c/lark/qr.svg")).text, /^<svg/);
  assert.equal((await call("/p/lark/site")).json.card, undefined);                                                    // the website feed doesn't carry it
  await save({ on: false, name: "Ann", phone: "07700 900001" }); assert.equal((await call("/c/lark")).status, 404); assert.equal((await call("/c/lark.vcf")).status, 404);
});
