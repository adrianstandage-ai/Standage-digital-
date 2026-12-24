// node --test     Runs the real server code against a real SQLite database in memory.
import { test, before } from "node:test"; import assert from "node:assert/strict"; import { DatabaseSync } from "node:sqlite"; import { readFileSync } from "node:fs";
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
let db, ann, bob, ade;
before(async () => {
  db = new DatabaseSync(":memory:"); db.exec(readFileSync(new URL("../migrations/0001_init.sql", import.meta.url), "utf8"));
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
    await worker.scheduled({}, env); await worker.scheduled({}, env); assert.equal(mails.length, 1); assert.match(mails[0], /August: how your website did[\s\S]*40 visits/); } finally { Date.now = real; }
});
test("logging out ends the session", async () => { const c = await login("bob@x.com", "9.9"); await call("/api/logout", { cookie: c, body: {} }); assert.equal((await call("/api/me", { cookie: c })).status, 401); });
