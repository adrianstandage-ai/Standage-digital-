/* Owner app, front end. One page, no build step. Screens are plain functions that return html; taps go through ACT. */
import { makeCrm } from "./crm.js";
import { makeInstall } from "./install.js";
import { makeDeck } from "./deck.js";
import { makeCard } from "./card.js";
const ADRIAN = "447751435993";                                   // Adrian's WhatsApp, for "ask for a change"
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], app = $("#app");
const { clock, money, state, on: hoursOn, days: DAYS } = window.SD;
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches, one = (n, a, b) => n === 1 ? a : b;
const I = { home: "M4 11.5 12 5l8 6.5V20h-5.5v-5.5h-5V20H4z", chat: "M4 5h16v11H10l-4.5 4v-4H4z", site: "M4 5h16v14H4zM4 9.5h16M7 7.2h.01M10 7.2h.01", chart: "M5 20v-7M12 20V5M19 20v-10", people: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.4a3.5 3.5 0 0 1 0 6.2M18 14.5c2.1.8 3.5 2.800 3.5 5.5", diary: "M4 6h16v14H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4", cash: "M17 7.5C16.300 5.9 14.9 5 13 5c-2.5 0-4 1.6-4 4v6.5c0 1.700-.8 3-2.2 3.5H17.5M6.5 12.5H14", back: "M15 5l-7 7 7 7", next: "M9 5l7 7-7 7", find: "M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM16 16l4.5 4.5", down: "M6 9l6 6 6-6", plus: "M12 5v14M5 12h14", x: "M6 6l12 12M18 6 6 18", phone: "M6.5 4h3l1.5 4.5-2 1.5a11 11 0 0 0 5 5l1.5-2L20 14.5v3a2 2 0 0 1-2.2 2A15.5 15.5 0 0 1 4.5 6.2 2 2 0 0 1 6.5 4z", mail: "M4 6h16v12H4zM4 7l8 6 8-6", tick: "M4.5 12.5l5 5L20 7" };
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`;
let S = null, site = "", draft = null, timer;
try { site = localStorage.getItem("sd-site") || ""; } catch {}

/* ---------- talking to the server ---------- */
async function api(path, data, opt = {}) {
  let r;
  try {
    r = await (window.sdFetch || fetch)("/api/" + path, { method: data === undefined ? "GET" : "POST", credentials: "same-origin", ...opt,
      headers: { "x-sd": "1", ...(S ? { "x-site": S.site.slug } : site ? { "x-site": site } : {}), ...(data === undefined ? {} : { "content-type": "application/json" }), ...opt.headers }, body: opt.body ?? (data === undefined ? undefined : JSON.stringify(data)) });
  } catch { throw Error("No signal. Nothing was changed, so try again in a moment."); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) { S = null; login(); throw Error(""); }
  if (!r.ok) throw Object.assign(Error({ big: "That file is too big. Photos up to 12 MB, videos up to 60 MB.", type: "That kind of file won't work. Use a photo or a video.", full: "You've reached 300 photos. Remove a few first.", slow: "Too many tries. Wait 15 minutes and try again.", nothing: "There's nothing to undo." }[j.error] || "That didn't work. Try again, and message Adrian if it keeps happening."), { code: j.error });
  return j;
}
function toast(t, bad) { if (!t) return; const e = $("#toast"); e.textContent = t; e.className = "on" + (bad ? " bad" : ""); clearTimeout(timer); timer = setTimeout(() => e.className = "", bad ? 6000 : 3600); }
async function load() {
  try { S = await api("me"); } catch (e) { if (e.code === undefined && !S && e.message) offline(e.message); else if (site && !S && e.message) { site = ""; return load(); } else if (e.message) toast(e.message, 1); return false; }
  site = S.site.slug; try { localStorage.setItem("sd-site", site); } catch {}
  const t = S.site.theme, st = document.documentElement.style;
  for (const [k, v] of [["--ink", t.ink], ["--accent", t.accent], ["--on", t.onAccent], ["--tint", t.tint]]) if (/^#[0-9a-f]{6}$/i.test(v || "")) st.setProperty(k, v); else st.removeProperty(k);
  try { if (t.photo) localStorage.setItem("sd-pic", new URL(t.photo, location.href).href); } catch {}
  if (S.site.crm) try { S.crm = await api("crm"); } catch (e) { S.site.crm = false; toast(e.message, 1); }
  document.title = S.site.name;
  return true;
}
function offline(m) { app.innerHTML = `<div class="load" style="color:#fff;padding:22px;text-align:center"><p style="font-size:22px">${esc(m)}<br><br><button class="btn a" data-a="again" style="margin:auto">Try again</button></p></div>`; }

/* ---------- words ---------- */
const first = n => String(n).trim().split(/\s+/)[0], waiting = () => S.enquiries.filter(e => e.status === "new"), pend = () => S.reviews.filter(r => r.status === "pending");
const lday = t => new Date(t).toLocaleDateString("en-CA", { timeZone: "Europe/London" }), at = d => new Date(d + "T12:00:00Z");
const dm = (d, o = { day: "numeric", month: "short" }) => at(d).toLocaleDateString("en-GB", { ...o, timeZone: "UTC" });
const wd = d => at(d).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
function ago(t) { const m = (Date.now() - Date.parse(t)) / 6e4; if (m < 2) return "just now"; if (m < 60) return Math.round(m) + " mins"; if (m < 90) return "an hour"; if (m < 1320) return Math.round(m / 60) + " hours"; if (m < 2160) return "a day"; return m < 20160 ? Math.round(m / 1440) + " days" : dm(lday(t)); }
function when(t) { const d = lday(t), h = new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" }); return (d === S.today ? "Today" : d === lday(Date.now() - 864e5) ? "Yesterday" : wd(d) + " " + dm(d)) + " at " + h; }
const span = m => m < 60 ? [Math.max(1, m), one(m, "minute", "minutes")] : m < 2880 ? [Math.round(m / 60), one(Math.round(m / 60), "hour", "hours")] : [Math.round(m / 1440), "days"];
const SRC = { google: "from Google", facebook: "from Facebook", instagram: "from Instagram", tiktok: "from TikTok", whatsapp: "from WhatsApp", nextdoor: "from Nextdoor", qr: "from your QR code", direct: "straight to your site", other: "from another website", linkedin: "from LinkedIn" };
const intl = p => { p = String(p || "").replace(/[^\d+]/g, ""); return p.startsWith("+") ? p.slice(1) : p.startsWith("00") ? p.slice(2) : p.startsWith("0") ? "44" + p.slice(1) : p; };
const mobile = p => /^447/.test(intl(p));
const daysBetween = (a, b) => Math.round((at(b) - at(a)) / 864e5);
// England's bank holidays. Add the next year's when gov.uk publishes them.
const BANK = [["2026-12-25", "Christmas Day"], ["2026-12-28", "Boxing Day bank holiday"], ["2027-01-01", "New Year's Day"], ["2027-03-26", "Good Friday"], ["2027-03-29", "Easter Monday"], ["2027-05-03", "May bank holiday"], ["2027-05-31", "Spring bank holiday"], ["2027-08-30", "Summer bank holiday"], ["2027-12-27", "Christmas bank holiday"], ["2027-12-28", "Boxing Day bank holiday"]];

/* ---------- screens ---------- */
const TABS = [["", "home", "Home"], ["enquiries", "chat", "Enquiries"], ["website", "site", "Website"], ["report", "chart", "Report"]];
const CTABS = [["", "home", "Home"], ["people", "people", "People"], ["diary", "diary", "Diary"], ["money", "cash", "Money"], ["website", "site", "Website"]];
const tabs = k => { const T = S.site.crm ? CTABS : TABS, i = T.findIndex(t => t[0] === (S.site.crm ? { enquiries: "people", report: "" }[k] ?? k : k)), w = waiting().length, r = pend().length; return `<div class="tabs"><nav style="--t:${i};--c:${T.length}" aria-label="Main"><i></i>${T.map((t, j) => `<a href="#${t[0]}"${i === j ? ' aria-current="page"' : ""}>${ic(t[1])}${t[2]}${j === 1 && w ? `<b aria-label="${w} waiting">${w}</b>` : t[0] === "website" && r ? `<b aria-label="${r} to check">${r}</b>` : ""}</a>`).join("")}</nav></div>`; };
const person = e => `<li class="${[e.read_at ? "" : "un", e.status === "new" && Date.now() - Date.parse(e.created_at) > 864e5 ? "late" : ""].join(" ")}"><a href="#enquiries/${e.id}"><strong>${esc(e.name)}</strong><time>${e.status === "won" ? money(e.value) : ago(e.created_at)}</time><p>${esc(e.message || e.service || "No message")}</p></a></li>`;
const count = n => ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"][n] || n;

function nextOff() {              // the next bank holiday within three weeks that nobody has decided about yet
  if (!S.content.hours) return null;
  let skip = []; try { skip = JSON.parse(localStorage.getItem("sd-off-" + S.site.slug)) || []; } catch {}
  return BANK.find(([d]) => { const n = daysBetween(S.today, d); return n >= 0 && n <= 21 && !skip.includes(d) && !S.content.hours.special.some(s => s.date === d) && S.content.hours.week[(at(d).getUTCDay() + 6) % 7]; });
}
/* What a new owner still has to fill in. Each line goes once it's done, and the lot can be put away. */
function begin() {
  try { if (localStorage.getItem("sd-begun-" + S.site.slug)) return ""; } catch {}
  const l = [[S.content.prices?.items?.length, "#website/prices", "Add your prices", "On your website and in your quotes"], [S.content.hours, "#website/hours", "Set your opening hours", "So people know when to ring"], ...(S.site.crm ? CRM.begin() : [])].filter(x => !x[0]);
  return S.role !== "owner" || !l.length ? "" : `<div class="in"><div class="grp"><h2>Get set up</h2><span>${l.length} left</span></div>${l.map(([, g, a, b]) => `<${g[0] === "#" ? `a href="${g}"` : `button data-a="${g}"`} class="row"><strong>${a}</strong><em>${ic("next")}</em><p>${b}</p></${g[0] === "#" ? "a" : "button"}>`).join("")}<button class="txt" data-a="begun">I don't need these</button></div>`;
}
function home() {
  const w = [...waiting()].reverse(), st = state(S.content.hours), off = nextOff(), n = w.length, t = S.site.theme, own = S.role === "owner", more = own ? DECK.list().length - DECK.list().filter(x => x.key.startsWith("x:enquiries/")).length : 0, start = begin(), fresh = start && !S.enquiries.length && !S.crm?.customers.length;
  app.innerHTML = tabs("") + `<header class="hero${t.photo ? "" : " bare"}${own && !fresh ? " low" : ""}">${t.photo ? `<img src="${esc(t.photo)}" alt="" style="object-position:${esc(t.focus || "50% 50%")}">` : ""}<div class="top"><div class="nm">${esc(S.site.name)}${st ? `<span class="st${st.open ? " on" : ""}">${st.text}</span>` : ""}</div><span class="tops"><button class="me" data-a="find" aria-label="Find anything">${ic("find")}</button><button class="me" data-a="account" aria-label="Your account">${esc((S.person || S.site.name)[0])}</button></span></div>
  <div class="slab">${n ? `<h1>${count(n)} ${one(n, "person is", "people are")} waiting for you.</h1><a class="btn" href="#enquiries/${w[0].id}">Answer ${esc(first(w[0].name))}</a>` : fresh ? `<h1>Welcome${S.person ? ", " + esc(first(S.person)) : ""}.</h1><p>Here's how to get set up.</p>` : `<h1>${more ? "Everyone's had an answer." : "You're all caught up."}</h1><p>${more ? `${count(more)} ${one(more, "thing", "things")} to do below.` : "Nobody is waiting for an answer."}</p>`}</div></header>
  ${fresh ? start + INST.button() + DECK.html() : DECK.html() + start + INST.button()}${CARD.strip()}
  ${n && !own ? `<div class="in"><ul class="people">${w.slice(0, 4).map(person).join("")}</ul></div>` : ""}
  ${off ? `<section class="ask"><div class="in"><h2>${esc(off[1])} is ${daysBetween(S.today, off[0]) === 0 ? "today" : daysBetween(S.today, off[0]) === 1 ? "tomorrow" : daysBetween(S.today, off[0]) < 7 ? wd(off[0]) : "on " + dm(off[0], { day: "numeric", month: "long" })}. Are you closed?</h2><div class="two"><button class="btn" data-a="shut" data-d="${off[0]}" data-l="${esc(off[1])}">Yes, closed</button><button class="btn o" data-a="openday" data-d="${off[0]}">No, open</button></div></div></section>` : ""}
  ${S.site.crm ? CRM.homeMid() : S.site.crmLink ? `<section class="ask" style="background:none"><div class="in"><h2>Customers, quotes and invoices</h2><p style="margin:12px 0 20px">They're in your back office, for both businesses.</p><a class="btn" href="${esc(S.site.crmLink)}">Open your back office</a></div></section>` : ""}
  <a class="sofar" href="#report" style="margin-top:${off || !n || S.site.crm || S.site.crmLink ? 0 : 34}px" id="sofar"><div class="in"><p>Visits to your website in the last 30 days</p><div class="n" id="sv">&nbsp;</div></div><div id="sg" style="height:142px"></div><div class="in trio" id="st" style="min-height:130px"></div><div class="in more">See this month's report${ic("next")}</div></a>
  ${intl(S.site.phone) === ADRIAN ? "" : `<section class="ade"><div class="in"><div class="hd"><img src="img/adrian.webp" alt="Adrian"><h2>${S.work.length ? "What Adrian's done for you" : "Need something changed?"}</h2></div>${S.work.length ? `<ul class="done">${S.work.slice(0, 4).map(x => `<li><time>${dm(x.day)}</time><span>${esc(x.text)}</span></li>`).join("")}</ul>` : `<p style="margin:18px 0 24px">Send Adrian a message and he'll sort it.</p>`}<button class="btn o" data-a="adrian" style="width:100%">Ask Adrian for a change</button></div></section>`}`;
  sofar(); INST.ask(() => S && !location.hash.slice(1));
}
const reps = {};
const rep = async m => reps[S.site.slug + (m || "")] ||= await api("report" + (m ? "?month=" + m : ""));
async function sofar() {
  let c, p; try { c = await rep(); p = c.months[1] ? await rep(c.months[1]) : null; } catch (e) { return toast(e.message, 1); }
  if (!$("#sv")) return;
  const all = { ...(p ? p.cur.days : {}), ...c.cur.days }, v = []; let from = lday(Date.now() - 29 * 864e5);
  for (let i = 29; i >= 0; i--) v.push(all[lday(Date.now() - i * 864e5)] || 0);
  const e = S.enquiries.filter(x => x.day >= from), wn = e.filter(x => x.status === "won"), tot = v.reduce((a, b) => a + b, 0);
  countUp($("#sv"), tot);
  const s = v.map((_, i) => { const q = v.slice(Math.max(0, i - 2), i + 3); return q.reduce((a, b) => a + b, 0) / q.length; }), mx = Math.max(1, ...s), pt = s.map((y, i) => `${(i / 29 * 400).toFixed(1)},${(112 - y / mx * 100).toFixed(1)}`).join(" ");
  $("#sg").innerHTML = `<svg viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,120 ${pt} 400,120" fill="var(--accent)" opacity=".2"/><polyline points="${pt}" fill="none" stroke="var(--accent)" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>`;
  $("#st").innerHTML = `<div><b>${e.length}</b><span>got in touch</span></div><div><b>${wn.length}</b><span>${one(wn.length, "job won", "jobs won")}</span></div><div><b>${money(Math.round(wn.reduce((a, x) => a + x.value, 0)))}</b><span>of work</span></div>`;
}
function countUp(el, to) {
  if (calm || !to || document.hidden) return el.textContent = to.toLocaleString("en-GB");
  new IntersectionObserver((es, o) => { if (!es[0].isIntersecting) return; o.disconnect(); const t0 = performance.now(); (function f(t) { const p = Math.min(1, Math.max(0, (t - t0) / 900)); el.textContent = Math.round(to * (1 - (1 - p) ** 4)).toLocaleString("en-GB"); if (p < 1) requestAnimationFrame(f); })(t0); }).observe(el); el.textContent = "0";
}

function enquiries() {
  const g = [["Waiting for you", waiting().reverse(), ""], ["Replied, no answer yet", S.enquiries.filter(e => e.status === "replied"), ""], ["Jobs won", S.enquiries.filter(e => e.status === "won"), "won"], ["Didn't happen", S.enquiries.filter(e => e.status === "lost"), ""]].filter(x => x[1].length), n = waiting().length;
  app.innerHTML = tabs("enquiries") + `<main class="in pg"><h1>${S.enquiries.length ? n ? `${n} waiting.` : "All answered." : "No enquiries yet."}</h1>${S.enquiries.length > 3 ? `<button class="look" data-a="find">${ic("find")}Find a person or number</button>` : ""}${S.enquiries.length ? "" : `<p style="font-size:21px">When someone fills in the form on your website, they show up here. Your phone can buzz too: <button class="txt" data-a="account">turn on alerts</button></p>`}
  ${g.map(([t, l, k]) => `<div class="grp"><h2>${t}</h2><span>${k ? money(l.reduce((a, e) => a + (e.value || 0), 0)) : l.length}</span></div><ul class="people">${l.slice(0, 60).map(person).join("")}</ul>`).join("")}</main>`;
}

function replies(e) {
  const hi = `Hi ${first(e.name)}, thanks for getting in touch.`, by = `\n\n${S.person ? S.person + ", " : ""}${S.site.name}`, job = e.service ? ` ${/^[A-Z][a-z]/.test(e.service) ? e.service[0].toLowerCase() + e.service.slice(1) : e.service}` : "";
  return [["Yes, I can", `${hi} Yes, I can do that${job ? ` (${job.trim()})` : ""} for you.${e.quoted ? ` The price you saw on the website, ${money(e.quoted)}, is right for what you've described.` : ""} What day suits you best?${by}`],
    ["I need to know more", `${hi} Could you send me a couple of photos and your postcode? Then I can give you a proper price.${by}`],
    ["Fully booked", `${hi} I'm fully booked at the moment, sorry. Would you like me to message you when I next have space?${by}`]];
}
function enquiry(id) {
  const e = S.enquiries.find(x => x.id === id); if (!e) return go("enquiries");
  if (!e.read_at) api("enquiry", { id, op: "read" }).then(r => e.read_at = r.item.read_at).catch(() => {});
  const R = replies(e), done = e.status !== "new", facts = [e.service, e.quoted ? "Saw " + money(e.quoted) : "", e.phone, e.email].filter(Boolean);
  const got = e.status === "replied" ? `<section class="got" id="got"><div class="in"><h2>Did you get the job?</h2><div class="two"><button class="btn a" data-a="won">Yes!</button><button class="btn o" data-a="lost">Not this time</button></div></div></section>`
    : e.status === "won" ? `<section class="got"><div class="in"><p>You won this one</p><div class="n" style="font-size:88px;color:var(--accent);margin:12px 0 10px">${money(e.value)}</div><button class="txt" data-a="won">Change the amount</button> &nbsp; <button class="txt" data-a="unwon">It didn't happen</button></div></section>`
    : e.status === "lost" ? `<section class="got"><div class="in"><h2>Not this time.</h2><p style="margin:12px 0">These things change. If they come back, tap below.</p><button class="txt" data-a="unwon">I got the job after all</button></div></section>` : "";
  const chat = `<section class="chat"><div class="in"><h2 style="font-size:32px;margin-bottom:16px">${done ? "Message " + esc(first(e.name)) + " again" : "Your reply"}</h2><div class="chips">${R.map((r, i) => `<button data-a="chip" data-i="${i}" aria-pressed="${!done && !i}">${r[0]}</button>`).join("")}</div><div class="bub"><textarea id="msg" rows="3" aria-label="Your reply">${esc(done ? "Hi " + first(e.name) + ", " : R[0][1])}</textarea></div>
  ${e.phone && mobile(e.phone) ? `<button class="btn g" style="width:100%" data-a="send" data-v="wa">Send on WhatsApp</button>` : e.email ? `<button class="btn g" style="width:100%" data-a="send" data-v="email">Send by email</button>` : ""}<div class="alt">${e.phone ? `<button class="btn o" data-a="send" data-v="call">Call</button>` : ""}${e.phone && mobile(e.phone) ? `<button class="btn o" data-a="send" data-v="sms">Text</button>` : ""}${e.email && mobile(e.phone) ? `<button class="btn o" data-a="send" data-v="email">Email</button>` : ""}</div></div></section>`;
  app.innerHTML = tabs("enquiries") + `<header class="who"><div class="in"><a class="back" href="#${S.site.crm ? "people" : "enquiries"}">${ic("back")}${S.site.crm ? "People" : "Everyone"}</a><h1>${esc(e.name)}</h1><p>${when(e.created_at)}, ${SRC[e.source] || "from your site"}</p></div></header>
  <main><div class="in"><p class="said">${esc(e.message || "They didn't leave a message.")}</p><p class="facts">${facts.map(f => `<span>${esc(f)}</span>`).join("")}</p>${S.site.crm ? CRM.onEnquiry(e) : ""}</div>${done ? got + chat : chat}
  <div class="in"><div class="fld"><label for="note">Your notes</label><textarea id="note" rows="2" placeholder="Only you see these">${esc(e.note || "")}</textarea></div><p style="margin:26px 0 60px;display:flex;justify-content:space-between;flex-wrap:wrap">${done ? `<button class="txt" data-a="unreply">Move back to waiting</button>` : `<button class="txt" data-a="replied">I've already replied</button>`}<button class="txt" style="color:var(--stop)" data-a="del">Delete</button></p></div></main>`;
  const m = $("#msg"), n = $("#note"), fit = t => { t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; };
  [m, n].forEach(t => { fit(t); t.oninput = () => fit(t); }); document.fonts.ready.then(() => { if (m.isConnected) fit(m); });
  n.onchange = () => setE(e, { op: "note", note: n.value }).then(() => toast("Note saved")).catch(oops);
}
const oops = e => toast(e.message, 1), cur = () => S.enquiries.find(x => x.id === location.hash.split("/")[1]);
async function setE(e, d) { const r = await api("enquiry", { id: e.id, ...d }); Object.assign(e, r.item); for (const k in reps) delete reps[k]; }
async function status(e, s, value) { try { await setE(e, { op: "status", status: s, value }); return true; } catch (x) { oops(x); return false; } }

/* ---------- the website screens ---------- */
const PARTS = {
  prices: ["Prices", () => { const p = S.content.prices.items.filter(i => !i.hidden); return p.length ? `${p.length} on your site, from ${money(Math.min(...p.map(i => i.amount)))}` : "None on your site yet"; }],
  hours: ["Opening hours", () => state(S.content.hours)?.text || "Not set yet"],
  notice: ["Notice", () => { const n = S.content.notice; return n.on && (!n.until || n.until >= S.today) ? n.text : "Nothing showing. Good for days off and offers"; }],
  photos: ["Photos", () => S.photos.length ? `${S.photos.length} on your site` : "Show off your latest job"],
  reviews: ["Reviews", () => pend().length ? `${pend().length} waiting for you to read` : `${S.reviews.filter(r => r.status === "live").length} on your site`]
};
const frame = cls => `<div class="see ${cls}"><iframe title="Your website" tabindex="-1" src="${esc(S.site.url + (S.site.url.includes("?") ? "&" : "?") + "sd-preview=1")}" style="height:${Math.max(700, innerHeight)}px"></iframe>${cls === "big" ? `<a class="lbl" href="${esc(S.site.url)}" target="_blank" rel="noopener">Open your website</a>` : ""}</div>`;
let ready = false;
addEventListener("message", m => { const f = $(".see iframe"); if (!f || m.source !== f.contentWindow || m.data?.sd !== "ready") return; ready = true; f.classList.add("in-view"); show(true); });
document.addEventListener("load", e => { const f = e.target; if (f.tagName === "IFRAME") setTimeout(() => f.classList.add("in-view"), 900); }, true);
function show(scroll) {           // send the unsaved changes to the site shown above the editor
  const f = $(".see iframe"); if (!f || !ready || !draft) return;
  const v = draft.value, k = draft.key, today = S.today;
  const c = k === "prices" ? { prices: v.items.filter(i => i.name && !i.hidden) } : k === "hours" ? { hours: v } : k === "notice" ? { notice: v.text && v.on && (!v.until || v.until >= today) ? v.text : "" } : k === "reviews" ? { reviews: S.reviews.filter(r => r.status === "live") } : { photos: S.photos };
  f.contentWindow.postMessage({ sd: "draft", content: c, area: k, item: draft.item || "", height: f.parentNode.clientHeight, scroll: !!scroll }, new URL(S.site.url, location.href).origin);
}
function website() {
  ready = false; draft = null;
  app.innerHTML = tabs("website") + frame("big") + `<main class="in pg"><h1>Change your website.</h1><p class="soft">You see each change before anyone else does.</p><ul class="menu" style="margin-top:20px">${Object.entries(PARTS).map(([k, p]) => `<li><a class="row" href="#website/${k}" style="text-decoration:none"><strong>${p[0]}</strong>${k === "reviews" && pend().length ? `<em class="hot">${pend().length}</em>` : `<em>${ic("next")}</em>`}<p>${esc(p[1]())}</p></a></li>`).join("")}</ul></main>`;
}
const same = () => JSON.stringify(draft.value) === draft.was;
const bar = () => { const b = $("#bar"); if (!b) return; b.innerHTML = same() ? draft.saved ? `<span>It's live. <button data-a="undo">Undo</button></span>` : `<span>Change anything below.<br>Nothing goes live until you say.</span>` : `<div class="act"><button class="txt" data-a="cancel">Cancel</button><button class="btn a" data-a="publish">Put it live</button></div>`; };
const touched = id => draft.item = id;
const changed = () => { draft.moved = true; bar(); show(!!draft.item); };
function edit(k) {
  if (!PARTS[k]) return go("website"); ready = false;
  const value = k === "photos" || k === "reviews" ? {} : structuredClone(S.content[k] || { week: [[540, 1020], [540, 1020], [540, 1020], [540, 1020], [540, 1020], null, null], special: [] });
  draft = { key: k, value, was: JSON.stringify(k === "hours" && !S.content.hours ? {} : value), open: -1 };
  const saves = k !== "photos" && k !== "reviews";
  app.innerHTML = `<div class="live">${frame("")}<div class="bar"><a class="back" href="#website">${ic("back")}Back</a><div id="bar" style="justify-self:end" aria-live="polite">${saves ? "" : `<span>${k === "photos" ? "Photos go live as soon as you add them." : "Nothing shows until you approve it."}</span>`}</div></div></div><main class="pg" id="ed" style="padding-top:30px"></main>`;
  if (saves) bar(); ({ prices, hours, notice, photos, reviews })[k]();
}
/* prices */
function prices() {
  const L = draft.value.items;
  $("#ed").innerHTML = `<div class="in"><h1>Prices</h1><div style="margin-top:18px">${L.map((i, n) => `<div class="pr${draft.open === n ? " op" : ""}${i.hidden ? " hid" : ""}" data-n="${n}"><input class="nme" data-f="name" value="${esc(i.name)}" placeholder="What is it?" aria-label="Name" maxlength="80"><div class="ln"><button class="sub" data-a="more" aria-expanded="${draft.open === n}">${i.hidden ? "Hidden from your site" : esc([i.from ? "from" : "", i.unit].filter(Boolean).join(", ") || "More")}${ic("down")}</button><div class="amt"><button class="pm" data-a="step" data-d="-1" aria-label="Less">&minus;</button><label class="n">£<input data-f="amount" inputmode="decimal" value="${i.amount}" aria-label="Price of ${esc(i.name)}" style="width:${String(i.amount).length + .3}ch"></label><button class="pm" data-a="step" data-d="1" aria-label="More">+</button></div></div>
  ${draft.open === n ? `<div class="more"><div><span class="lab">Per what?</span><input class="inp" data-f="unit" value="${esc(i.unit)}" placeholder="an hour, a visit, each" maxlength="30"></div><div><span class="lab">A few words about it</span><input class="inp" data-f="note" value="${esc(i.note)}" placeholder="Optional" maxlength="120"></div><div class="acts"><button class="txt" data-a="from">${i.from ? "Remove “from”" : "Say “from”"}</button><button class="txt" data-a="hide">${i.hidden ? "Show on site" : "Hide from site"}</button>${n ? `<button class="txt" data-a="up">Move up</button>` : ""}<button class="txt" style="color:var(--stop)" data-a="rm">Remove</button></div></div>` : ""}</div>`).join("")}</div><button class="btn o" style="width:100%;margin-top:26px" data-a="addp">${ic("plus")}Add a price</button></div>`;
}
/* opening hours */
let lo = 360, hi = 1320;
const pc = m => (m - lo) / (hi - lo) * 100;
function hours() {
  const v = draft.value, all = v.week.filter(Boolean); lo = Math.min(360, ...all.map(w => Math.floor(w[0] / 60) * 60)); hi = Math.max(1260, ...all.map(w => Math.ceil(w[1] / 60) * 60));
  const listed = [...BANK.filter(([d]) => d >= S.today).slice(0, 5).map(([date, label]) => ({ date, label })), ...v.special.filter(s => s.date >= S.today && !BANK.some(b => b[0] === s.date))].sort((a, b) => a.date.localeCompare(b.date));
  $("#ed").innerHTML = `<div class="in"><h1>Opening hours</h1><p style="margin:12px 0 18px">Slide the ends of each bar.</p><div style="--hrs:${(hi - lo) / 60}">${v.week.map((w, i) => day(w, i)).join("")}</div>
  <h2 style="margin:54px 0 6px">Days off</h2>${listed.map(l => { const s = v.special.find(x => x.date === l.date), norm = v.week[(at(l.date).getUTCDay() + 6) % 7]; return `<div class="off-d" data-d="${l.date}" data-l="${esc(l.label)}"><strong style="font-size:22px">${esc(l.label || "Day off")}</strong><div class="soft">${wd(l.date)} ${dm(l.date, { day: "numeric", month: "long" })}</div><div class="seg"><button data-a="offn" aria-pressed="${!s}">${norm ? "Open as normal" : "Closed as normal"}</button><button data-a="offy" aria-pressed="${!!s && !s.open}">Closed</button></div></div>`; }).join("")}
  <div class="fld"><label for="nd">Another day off</label><input type="date" id="nd" min="${S.today}"><button class="btn o" style="width:100%;margin-top:16px" data-a="addoff">${ic("plus")}Add it</button></div></div>`;
}
const tight = w => pc(w[1]) - pc(w[0]) < 50, beside = w => tight(w) ? `<span class="bes" style="${pc(w[1]) > 55 ? `right:${100 - pc(w[0])}%` : `left:${pc(w[1])}%`}">${label(w)}</span>` : "";
const label = w => `${clock(w[0])} to ${clock(w[1])}`;
const day = (w, i) => `<div class="wk" data-i="${i}"><b>${DAYS[i].slice(0, 3)}</b>${w ? `<div class="rail"><button class="fill" data-a="fine" aria-expanded="${draft.open === i}" aria-label="${DAYS[i]} ${label(w)}. Tap to set exact times" style="left:${pc(w[0])}%;width:${pc(w[1]) - pc(w[0])}%">${tight(w) ? "" : label(w)}</button>${beside(w)}<span class="h a" data-h="0" style="left:${pc(w[0])}%"></span><span class="h z" data-h="1" style="left:${pc(w[1])}%"></span></div>` : `<div class="rail off">Closed</div>`}<button class="tg" data-a="toggle">${w ? "Day off" : "Open"}</button>${w && draft.open === i ? `<div class="fine">${[["Opens", 0], ["Closes", 1]].map(([t, k]) => `<div><span>${t}</span><span><button class="pm" data-a="nudge" data-k="${k}" data-d="-15" aria-label="${t} earlier">&minus;</button><output>${clock(w[k])}</output><button class="pm" data-a="nudge" data-k="${k}" data-d="15" aria-label="${t} later">+</button></span></div>`).join("")}<button class="txt" data-a="copy">Use these times Monday to Friday</button></div>` : ""}</div>`;
function redraw(i) { touched("d" + i); const e = $(`.wk[data-i="${i}"]`); e.outerHTML = day(draft.value.week[i], i); changed(); }
app.addEventListener("pointerdown", e => {
  const h = e.target.closest(".rail .h"); if (!h) return;
  const row = h.closest(".wk"), i = +row.dataset.i, k = +h.dataset.h, rail = h.parentNode, r = rail.getBoundingClientRect(), w = draft.value.week[i], f = rail.querySelector(".fill");
  h.setPointerCapture(e.pointerId); let moved = false;
  const move = p => { let m = Math.round((lo + (p.clientX - r.left) / r.width * (hi - lo)) / 30) * 30; m = k ? Math.max(w[0] + 60, Math.min(hi, m)) : Math.min(w[1] - 60, Math.max(lo, m)); if (m === w[k]) return; moved = true; w[k] = m; h.style.left = pc(m) + "%"; f.style.left = pc(w[0]) + "%"; f.style.width = pc(w[1]) - pc(w[0]) + "%"; f.textContent = tight(w) ? "" : label(w); rail.querySelector(".bes")?.remove(); rail.insertAdjacentHTML("beforeend", beside(w)); navigator.vibrate?.(4); touched("d" + i); show(true); };
  const end = u => { h.removeEventListener("pointermove", move); if (moved) redraw(i); else if (u.type === "pointerup") ACT.fine(h); };      // a tap on an end opens the exact times
  h.addEventListener("pointermove", move); h.addEventListener("pointerup", end, { once: true }); h.addEventListener("pointercancel", end, { once: true });
});
/* notice */
function notice() {
  const v = draft.value, off = S.content.hours?.special.find(s => s.date >= S.today && !s.open), ideas = [off ? `We're closed on ${dm(off.date, { weekday: "long", day: "numeric", month: "long" })}${off.label ? ` for ${off.label}` : ""}.` : "We're closed on Monday.", "We have space this week. Message us to book.", "Phones are down today. Please use the form."];
  $("#ed").innerHTML = `<div class="in"><h1>Notice</h1><p style="margin:12px 0 24px">A line across the top of your website.</p></div><div class="note"><div class="in"><textarea id="nt" maxlength="160" rows="3" placeholder="Type your notice" aria-label="Your notice">${esc(v.text)}</textarea></div></div><div class="in"><div class="chips" style="margin-top:18px">${ideas.map(t => `<button data-a="idea">${esc(t)}</button>`).join("")}</div>
  <div class="fld"><label for="un">Take it down after</label><input type="date" id="un" min="${S.today}" value="${esc(v.until)}"></div>${S.content.notice.on ? `<button class="btn o" style="width:100%;margin-top:30px" data-a="noticeoff">Take the notice down now</button>` : ""}</div>`;
  $("#nt").oninput = e => { v.text = e.target.value; v.on = !!v.text.trim(); changed(); };
  $("#un").onchange = e => { v.until = e.target.value; changed(); };
}
/* photos */
function photos() {
  $("#ed").innerHTML = `<div class="in"><h1>Photos</h1><p style="margin:12px 0 22px">${S.photos.length ? "Tap one to add a few words or take it down." : "People like to see your real work."}</p></div><div class="mos"><label class="add">${ic("plus")}<span id="up">Add photos or a video</span><input type="file" accept="image/*,video/mp4,video/quicktime,video/webm" multiple id="fl"></label>${S.photos.map(p => `<button data-a="photo" data-id="${p.id}" aria-label="${esc(p.caption || "Photo")}">${p.kind === "video" ? `<video src="${esc(p.url)}#t=0.1" muted playsinline preload="metadata"></video>` : `<img src="${esc(p.url)}" alt="${esc(p.caption)}" loading="lazy">`}</button>`).join("")}</div>`;
  $("#fl").onchange = async e => {
    const files = [...e.target.files]; let ok = 0;
    for (const f of files) {
      const u = $("#up"); if (u) u.textContent = `Adding ${ok + 1} of ${files.length}...`;
      try { const b = await shrink(f), r = await api(`photo?w=${b.w}&h=${b.h}`, undefined, { method: "PUT", body: b.blob, headers: { "content-type": b.blob.type } }); S.photos.unshift(r.item); ok++; } catch (x) { oops(x); break; }
    }
    if (draft?.key !== "photos") return; photos(); show(true); if (ok) toast(ok === 1 ? "It's on your website" : `${ok} are on your website`);
  };
}
async function shrink(f) {        // big phone photos are made smaller here, which also strips where they were taken
  if (f.type.startsWith("video/")) return { blob: f, w: 0, h: 0 };
  let im; try { im = await createImageBitmap(f, { imageOrientation: "from-image" }); } catch { throw Error("That photo won't open. Try a different one."); }
  const k = Math.min(1, 1800 / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
  return { blob: await new Promise(r => c.toBlob(r, "image/jpeg", .84)), w: c.width, h: c.height };
}
/* reviews */
function reviews() {
  const p = pend(), l = S.reviews.filter(r => r.status === "live"), card = (r, live) => `<div class="rv${live ? " sm" : ""}"><div class="stars" role="img" aria-label="${r.stars} out of 5">${"★".repeat(r.stars)}</div><blockquote>${esc(r.text)}</blockquote><p>${esc(r.name)}${r.role ? ", " + esc(r.role) : ""} <span class="soft">${dm(r.day)}</span></p>${live ? `<button class="txt" data-a="rv" data-id="${r.id}" data-s="off">Take it off</button>` : `<div class="two"><button class="btn g" data-a="rv" data-id="${r.id}" data-s="live">Put it live</button><button class="btn o" data-a="rv" data-id="${r.id}" data-s="off">Leave it off</button></div>`}</div>`;
  $("#ed").innerHTML = `<div class="in"><h1>${p.length ? one(p.length, "One new review.", p.length + " new reviews.") : "Reviews"}</h1>${p.map(r => card(r)).join("")}<button class="btn" style="width:100%;margin-top:28px" data-a="askrv">Ask a customer for a review</button>${l.length ? `<h2 style="margin-top:50px">On your site</h2>${l.map(r => card(r, 1)).join("")}` : ""}</div>`;
}

/* ---------- monthly report ---------- */
async function reportView(m) {
  app.innerHTML = tabs("report") + `<div class="load" style="height:70svh"></div>`;
  let r; try { r = await rep(m); if (!m && r.partial && r.upTo < 6 && r.months[1]) r = await rep(r.months[1]); } catch (e) { return oops(e); }
  if (!location.hash.startsWith("#report")) return;
  const c = r.cur, l = r.last, i = r.months.indexOf(r.month), mx = Math.max(1, ...c.sources.map(s => s.n)), rt = c.replyMins == null ? null : span(c.replyMins);
  const vs = (a, b) => !l ? "" : a === b ? `<p class="soft cmpr">The same as ${l.name}${r.partial ? " at this point" : ""}.</p>` : `<p class="soft cmpr">${r.partial ? `By this point in ${l.name} it was` : `In ${l.name} it was`} ${b}.</p>`;
  app.innerHTML = tabs("report") + `<header class="rp-top"><div class="in"><div class="mv no-print"><button data-a="mon" data-m="${r.months[i + 1] || ""}" ${r.months[i + 1] ? "" : "disabled"} aria-label="Month before">${ic("back")}</button><button data-a="mon" data-m="${r.months[i - 1] || ""}" ${i > 0 ? "" : "disabled"} aria-label="Month after">${ic("next")}</button></div><h1>${r.name}${r.partial ? " so far" : ""}</h1><p>${esc(story(r))}</p></div></header>
  <section class="sec"><div class="in"><div class="huge n" data-n="${c.visits}">${c.visits}</div><p class="say">${one(c.visits, "visit", "visits")} to your website.</p>${vs(c.visits, l?.visits.toLocaleString("en-GB"))}${c.visits ? chart(r) : ""}</div></section>
  ${c.sources.length ? `<section class="sec t"><div class="in"><h2>Where they came from</h2><div class="src">${c.sources.slice(0, 6).map(s => `<div><span>${s.name}</span><span>${s.n}</span><u style="width:${s.n / mx * 100}%"></u></div>`).join("")}</div></div></section>` : ""}
  <section class="sec d"><div class="in"><h2>From looking to booking</h2><div class="flow"><div><b>${c.visits}</b>came to your site</div><div><b>${c.taps.call + c.taps.whatsapp + c.taps.email}</b>tapped call, WhatsApp or email</div><div><b>${c.enquiries}</b>filled in your form</div><div><b>${c.won}</b>${one(c.won, "job won", "jobs won")}</div></div>${c.value ? `<div class="n" style="font-size:clamp(84px,27vw,170px);color:var(--accent);margin:44px 0 14px">${money(c.value)}</div><p class="say">of work you marked as won.</p>${vs(money(c.value), money(l?.value))}` : `<p style="margin-top:24px">When you get a job, mark it as won and it adds up here.</p>`}</div></section>
  ${rt ? `<section class="sec"><div class="in"><div class="huge n">${rt[0]}</div><p class="say">${rt[1]}. That's how long people usually wait to hear from you.</p>${l?.replyMins != null ? `<p class="soft cmpr">In ${l.name} it was ${span(l.replyMins).join(" ")}.</p>` : ""}</div></section>` : ""}
  ${c.work.length ? `<section class="sec t"><div class="in"><h2>What Adrian did</h2><ul class="done">${c.work.map(w => `<li><time>${dm(w.day)}</time><span>${esc(w.text)}</span></li>`).join("")}</ul></div></section>` : ""}
  <section class="sec" style="background:var(--accent);color:var(--on)"><div class="in"><h2>Next thing to do</h2><p class="say" style="margin:18px 0 26px">${esc(r.tip.text)}</p>${r.tip.go ? `<button class="btn no-print" style="width:100%" data-a="tip" data-g="${r.tip.go}">Do it now</button>` : ""}<button class="btn o no-print" style="width:100%;margin-top:10px" data-a="print">Save as a PDF</button></div></section>`;
  if (!calm) $$(".src u").forEach((u, k) => u.animate([{ transform: "scaleX(0)" }, { transform: "none" }], { duration: 700, delay: 80 * k, easing: "cubic-bezier(.2,.9,.3,1)", fill: "backwards" }));
}
function story(r) {
  const c = r.cur, l = r.last; if (!c.visits && !c.enquiries) return "Nothing counted yet. It starts with your first visitor.";
  const a = c.enquiries ? `${count(c.enquiries)} ${one(c.enquiries, "person", "people")} got in touch${c.won ? ` and you won ${c.won === 1 ? "one job" : count(c.won).toString().toLowerCase() + " jobs"}` : ""}.` : "No enquiries yet.";
  const d = l && l.visits >= 20 ? (c.visits - l.visits) / l.visits : 0;
  return a + (d > .08 ? " Your site is busier than last month." : d < -.08 ? " Your site is quieter than last month." : l && l.visits >= 20 ? " Visits are about the same as last month." : "");
}
function chart(r) {
  const n = r.length, v = Array.from({ length: n }, (_, i) => r.cur.days[r.month + "-" + String(i + 1).padStart(2, "0")] || 0), mx = Math.max(...v), w = 100 / n, best = v.indexOf(mx), dd = i => dm(r.month + "-" + String(i + 1).padStart(2, "0"), { weekday: "short", day: "numeric", month: "short" });
  return `<div class="days" data-v='${JSON.stringify(v.slice(0, r.upTo))}' data-m="${r.month}"><output></output><svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Visits each day. Busiest: ${dd(best)} with ${mx}">${v.map((y, i) => `<rect x="${i * w + w * .12}" width="${w * .76}" y="${100 - Math.max(y / mx * 100, i < r.upTo ? 1 : 0)}" height="${Math.max(y / mx * 100, i < r.upTo ? 1 : 0)}" fill="var(--ink)" opacity="${i === best ? 1 : .42}"/>`).join("")}</svg><div class="ax"><span>1</span><span>${n}</span></div></div><p style="margin-top:10px">Busiest day: ${dd(best)}, with ${mx}.</p><details class="no-print"><summary>See every day as a list</summary><table>${v.slice(0, r.upTo).map((y, i) => `<tr><td>${dd(i)}</td><td>${y}</td></tr>`).join("")}</table></details>`;
}
const scrub = e => { const d = e.target.closest?.(".days"); if (!d) return; const v = JSON.parse(d.dataset.v), s = d.querySelector("svg"), b = s.getBoundingClientRect(), n = s.children.length, i = Math.floor((e.clientX - b.left) / b.width * n), o = d.querySelector("output"); if (i < 0 || i >= v.length) return o.classList.remove("on"); o.textContent = `${dm(d.dataset.m + "-" + String(i + 1).padStart(2, "0"))}: ${v[i]}`; o.style.left = Math.min(b.width - 48, Math.max(48, (i + .5) / n * b.width)) + "px"; o.classList.add("on"); };
app.addEventListener("pointermove", scrub); app.addEventListener("pointerdown", scrub);

/* ---------- account, login ---------- */
const sheet = h => { closeSheet(); const d = document.createElement("div"); d.className = "sheet"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.innerHTML = `<div class="in"><button class="back" data-a="close">${ic("back")}Back</button>${h}</div>`; app.append(d); document.body.style.overflow = "hidden"; d.querySelector("button").focus({ preventScroll: true }); };
const closeSheet = () => { $$(".sheet,.view").forEach(x => x.remove()); document.body.style.overflow = ""; };
async function account() {
  const can = "serviceWorker" in navigator && "PushManager" in window && !S.demo; let on = false;
  if (can) on = !!(await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription());
  sheet(`<h2>${esc(S.site.name)}</h2><p class="soft">Logged in as ${esc(S.email)}</p>
  <div class="grp"><h2>Phone alerts</h2><span>${on ? "On" : "Off"}</span></div><p style="margin:14px 0 16px">Your phone buzzes when someone gets in touch.</p>${S.demo ? `<p class="soft">Alerts are switched off in this practice copy.</p>` : can ? `<button class="btn${on ? " o" : ""}" style="width:100%" data-a="${on ? "alertsoff" : "alerts"}">${on ? "Turn alerts off" : "Turn on alerts"}</button>` : `<p class="soft">On an iPhone, add the app to your home screen first and open it from there.</p>`}
  ${INST.done() ? INST.find() : `<div class="grp"><h2>Open it with one tap</h2></div>${INST.button().replace(`<div class="in">`, "<div>")}`}
  ${S.sites.length > 1 ? `<div class="grp"><h2>Your websites</h2></div>${S.sites.map(s => `<button class="row" data-a="site" data-s="${esc(s.slug)}"><strong>${esc(s.name)}</strong><em>${s.slug === S.site.slug ? "Open now" : ""}</em></button>`).join("")}` : ""}
  ${S.role === "support" ? `<div class="grp"><h2>Log what you did</h2></div><div class="fld" style="padding-top:12px"><textarea id="wl" rows="2" maxlength="300" placeholder="Changed the Christmas hours" aria-label="What you did"></textarea><button class="btn" style="width:100%;margin-top:14px" data-a="log">Add it to their report</button></div>` : ""}
  <div class="grp"><h2>Your records</h2></div><p style="margin:14px 0 16px">Everyone who got in touch, as a file that opens in Excel or Google Sheets. Kept here for two years.</p><button class="btn o" style="width:100%" data-a="csv">Download my enquiries</button>
  <p style="margin-top:44px"><button class="txt" data-a="logout">Log out</button></p><p><button class="txt" data-a="logoutAll">Lost a phone? Log out everywhere</button></p>`);
}
/* one box that finds people, prices and settings, whatever word the owner thinks of */
const PLACES = [["Change a price", "Website, Prices", "website/prices", "price cost charge rate add remove"], ["Opening hours", "Website, Opening hours", "website/hours", "hours open close times week"], ["Take a day off", "Website, Opening hours", "website/hours", "holiday bank christmas easter closed shut day off away"], ["Put up a notice", "Website, Notice", "website/notice", "notice offer message banner news sale"], ["Add a photo or video", "Website, Photos", "website/photos", "photo picture image video gallery upload job"], ["Read and approve reviews", "Website, Reviews", "website/reviews", "review stars rating feedback approve"], ["Ask for a review", "Website, Reviews", "website/reviews", "review google ask link"],
  ["Your business card", "Home", "card", "card business contact qr code share save number vcard"], ["Your jobs", "Home", "@dall", "jobs to do todo list remember remind task done"], ["Add a job", "Home", "@dadd", "add job todo remember remind task note"], ["This month's report", "Report", "report", "report visits visitors numbers stats traffic google money won"], ["Everyone who got in touch", "Enquiries", "enquiries", "enquiries messages customers leads people quotes contact"], ["Put this app on your home screen", "Your account", "@install", "install add home screen app icon desktop shortcut phone download"], ["Find the app's icon on your phone", "Your account", "@instfind", "icon lost missing where app drawer apps list home screen"], ["Turn on phone alerts", "Your account", "@account", "alerts notifications buzz phone sound"], ["Download my enquiries", "Your account", "@csv", "download export excel spreadsheet backup data"], ["Log out everywhere", "Your account", "@account", "lost stolen phone security log out"], ["Log out", "Your account", "@account", "log out sign password email account"]];
function hunt(q) {
  const w = q.toLowerCase().split(/\s+/).filter(Boolean), digits = q.replace(/\D/g, ""), has = t => w.every(x => t.includes(x));
  const go1 = PLACES.filter(p => !w.length || has((p[0] + " " + p[3]).toLowerCase())).map(p => `<button class="row" data-a="goto" data-g="${p[2]}"><strong>${p[0]}</strong><em>${ic("next")}</em><p>${p[1]}</p></button>`);
  if (S.site.crm) go1.unshift(...CRM.places.filter(p => !w.length || has((p[0] + " " + p[3]).toLowerCase())).map(p => `<button class="row" data-a="goto" data-g="${p[2]}"><strong>${p[0]}</strong><em>${ic("next")}</em><p>${p[1]}</p></button>`));
  if (!w.length) return go1.slice(0, 12).join("");
  const who = S.enquiries.filter(e => has([e.name, e.email, e.message, e.service, e.note, e.phone].join(" ").toLowerCase()) || (digits.length > 3 && intl(e.phone).includes(digits.replace(/^0/, "")))).slice(0, 30).map(e => `<button class="row" data-a="goto" data-g="enquiries/${e.id}"><strong>${esc(e.name)}</strong><em>${{ new: "Waiting", replied: "Replied", won: money(e.value), lost: "Didn't happen" }[e.status]}</em><p>${esc(e.message || e.phone || e.email)}</p></button>`);
  const pr1 = S.content.prices.items.filter(i => has((i.name + " " + i.note).toLowerCase())).map(i => `<button class="row" data-a="goto" data-g="website/prices"><strong>${esc(i.name)}</strong><em>${money(i.amount)}</em><p>Your price${i.unit ? ", " + esc(i.unit) : ""}</p></button>`);
  return [...(S.site.crm ? CRM.find(w, digits, has) : []), ...who, ...pr1, ...go1].join("") || `<p style="font-size:22px;margin:26px 0">Nothing found for “${esc(q)}”. Try fewer letters.</p>${intl(S.site.phone) === ADRIAN ? "" : `<button class="btn o" style="width:100%" data-a="adrian">Ask Adrian</button>`}`;
}
function login(email) {
  let pic = ""; try { pic = localStorage.getItem("sd-pic") || ""; } catch {}
  document.body.style.overflow = "";
  app.innerHTML = `<div class="login">${/^https?:\/\/[^"'()\s]+$/.test(pic) ? `<div class="pic" style="background-image:url('${pic}')"></div>` : `<div class="pic"><img src="img/icon-512.png" alt=""></div>`}${email ? `<form data-f="code"><h1>Check your email.</h1><p style="margin-top:14px">We sent 8 numbers to ${esc(email)}. Type them here within 15 minutes, and you stay logged in on this phone or computer.</p><input class="code" inputmode="numeric" autocomplete="one-time-code" maxlength="9" name="code" aria-label="8 numbers" required><button class="btn" style="width:100%">Go in</button><p style="margin-top:10px"><button type="button" class="txt" data-a="relog">Use a different email</button></p></form>` : `<form data-f="email"><h1>Your website, in your hand.</h1><input type="email" autocomplete="email" name="email" placeholder="Your email" aria-label="Your email" required><button class="btn" style="width:100%">Send me a code</button></form>`}</div>`;
  $("form").onsubmit = async e => {
    e.preventDefault(); const b = e.target.querySelector(".btn"), v = new FormData(e.target); b.disabled = true;
    try { if (email) { await api("code", { email, code: v.get("code") }); if (await load()) route(); } else { await api("login", { email: v.get("email") }); login(v.get("email")); $("form input").focus(); } }
    catch (x) { b.disabled = false; toast(email && x.code === "slow" ? "Too many tries. Tap the link in the email instead." : x.code === "code" ? "Those numbers didn't match. Check the newest email." : x.code === "email" ? "That email doesn't look right." : x.message, 1); }
  };
}

/* ---------- taps ---------- */
const go = h => { if (location.hash.slice(1) === h) route(); else location.hash = h; };
const pr = b => +b.closest(".pr").dataset.n, wk = b => +b.closest(".wk").dataset.i;
async function special(date, label, open) { const v = structuredClone(S.content.hours); v.special = v.special.filter(s => s.date !== date); if (!open) v.special.push({ date, label, open: null }); S.content.hours = (await api("content", { key: "hours", value: v })).value; }
function open(kind, e, t = $("#msg").value.trim()) {
  const u = { wa: `https://wa.me/${intl(e.phone)}?text=${encodeURIComponent(t)}`, sms: `sms:${e.phone.replace(/\s/g, "")}?&body=${encodeURIComponent(t)}`, call: `tel:${e.phone.replace(/\s/g, "")}`, email: `mailto:${e.email}?subject=${encodeURIComponent(S.site.name)}&body=${encodeURIComponent(t)}` }[kind];
  if (S.demo) return toast({ wa: "Practice copy. The real one opens WhatsApp with this message ready to send.", sms: "Practice copy. The real one opens your texts.", call: "Practice copy. The real one rings them.", email: "Practice copy. The real one opens your email." }[kind]);
  if (kind === "wa") window.open(u, "_blank", "noopener"); else location.href = u;
}
function csv(what, rows) {
  const cell = v => { v = String(v ?? "").replace(/\r?\n/g, " "); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };      // the ' stops a spreadsheet running it as a sum
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + rows.map(r => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" })); a.download = `${S.site.slug}-${what}-${S.today}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast(`${rows.length - 1} saved to your downloads`);
}
function party(big, small) {
  const d = document.createElement("div"); $("#toast").className = ""; d.className = "party"; d.setAttribute("role", "status"); d.innerHTML = `<div class="n">${big}</div><p>${esc(small)}</p>`; document.body.append(d);
  const end = () => { if (d.classList.contains("out")) return; d.classList.add("out"); setTimeout(() => d.remove(), calm ? 0 : 460); }; d.onclick = end; setTimeout(end, 2600);
}
const ACT = {
  begun() { try { localStorage.setItem("sd-begun-" + S.site.slug, "1"); } catch {} route(true); },
  find() { sheet(`<label for="fq"><h2>Find anything</h2></label><input id="fq" type="search" autocomplete="off" placeholder="A name, a number, a price..."><div id="fr">${hunt("")}</div>`); const i = $("#fq"); i.oninput = () => $("#fr").innerHTML = hunt(i.value.trim()); i.focus({ preventScroll: true }); },
  goto(b) { const g = b.dataset.g; closeSheet(); if (g[0] === "@") { const [f, k] = g.slice(1).split(":"); ACT[f]({ dataset: { k } }); } else go(g); },
  csv() { csv("enquiries", [["Date", "Name", "Phone", "Email", "Asked for", "Message", "Price seen", "Result", "Worth", "Notes"], ...S.enquiries.map(e => [e.day, e.name, e.phone, e.email, e.service, e.message, e.quoted, { new: "Waiting", replied: "Replied", won: "Won", lost: "Didn't happen" }[e.status], e.value, e.note])]); },
  again: () => boot(), account, close: closeSheet, relog: () => login(), print: () => print(), adrian() { const u = `https://wa.me/${ADRIAN}?text=${encodeURIComponent(`Hi Adrian, could you change something on the ${S.site.name} website? `)}`; S.demo ? toast("Practice copy. The real one opens a WhatsApp to Adrian.") : window.open(u, "_blank", "noopener"); },
  async shut(b) { await special(b.dataset.d, b.dataset.l, false); route(true); toast("Done. Your website says you're closed that day."); },
  openday(b) { const k = "sd-off-" + S.site.slug; try { localStorage.setItem(k, JSON.stringify([...(JSON.parse(localStorage.getItem(k)) || []), b.dataset.d])); } catch {} route(true); toast("Right. Your hours stay as they are."); },
  chip(b) { const e = cur(); $("#msg").value = replies(e)[+b.dataset.i][1]; $("#msg").oninput(); $$(".chips button").forEach(x => x.setAttribute("aria-pressed", x === b)); },
  async send(b) { const e = cur(); open(b.dataset.v, e); if (e.status === "new" && await status(e, "replied")) { enquiry(e.id); scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" }); } },
  async replied() { const e = cur(); if (await status(e, "replied")) { enquiry(e.id); toast("Moved to replied"); } },
  async unreply() { const e = cur(); if (await status(e, "new")) enquiry(e.id); },
  async unwon() { const e = cur(); if (await status(e, e.status === "lost" ? "replied" : "lost")) enquiry(e.id); },
  async lost() { const e = cur(); if (await status(e, "lost")) { toast("Noted. On to the next one."); go("enquiries"); } },
  won() { const e = cur(), v = e.value || e.quoted || 50, g = $(".got"); g.innerHTML = `<div class="in"><h2>What's it worth?</h2><div class="worth"><button class="pm" data-a="wstep" data-d="-1" aria-label="Less">&minus;</button><label class="n">£<input id="wv" inputmode="decimal" value="${v}" aria-label="Amount in pounds"></label><button class="pm" data-a="wstep" data-d="1" aria-label="More">+</button></div><button class="btn a" style="width:100%" data-a="wsave">Save it</button></div>`; const i = $("#wv"); (i.oninput = () => i.style.width = Math.max(1.2, i.value.length + .2) + "ch")(); g.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" }); },
  wstep(b) { const i = $("#wv"), v = parseFloat(i.value) || 0, s = v >= 200 ? 10 : 5; i.value = Math.max(0, +b.dataset.d > 0 ? Math.floor(v / s) * s + s : Math.ceil(v / s) * s - s); i.oninput(); },
  async wsave() {
    const e = cur(), v = parseFloat($("#wv").value.replace(/[^\d.]/g, "")) || 0, was = e.status; if (!(await status(e, "won", v))) return;
    if (S.site.crm && was !== "won") { const c = await ACT.cfrom(); S.crm.jobs.push((await api("crm", { op: "job.save", customer: c.id, item: { title: e.service || "Job", amount: v } })).job); }
    const t = S.enquiries.filter(x => x.status === "won").reduce((a, x) => a + x.value, 0); enquiry(e.id);
    party(money(v), `${first(e.name)} is a customer. That makes ${money(t)} from your website.${S.site.crm && was !== "won" ? " The job is in your diary, ready for a day." : ""}`);
  },
  async del() { const e = cur(); sheet(`<h2>Delete ${esc(first(e.name))}?</h2><p style="margin:14px 0 26px">Their message and phone number are removed for good.</p><div class="two"><button class="btn" style="background:var(--stop)" data-a="delyes">Delete</button><button class="btn o" data-a="close">Keep</button></div>`); },
  async delyes() { const e = cur(); await api("enquiry", { id: e.id, op: "delete" }); S.enquiries = S.enquiries.filter(x => x !== e); closeSheet(); go("enquiries"); toast("Deleted"); },
  // website
  async publish(b) { b.disabled = true; try { const r = await api("content", { key: draft.key, value: draft.value }); S.content[draft.key] = r.value; draft.value = structuredClone(r.value); draft.was = JSON.stringify(r.value); draft.saved = true; draft.open = -1; ({ prices, hours, notice })[draft.key](); changed(); toast("It's live on your website"); } finally { b.disabled = false; } },
  async undo() { const k = draft.key, r = await api("content", { key: k, undo: true }); S.content[k] = r.value; edit(k); toast("Back to how it was"); },
  cancel() { edit(draft.key); }, more(b) { const n = pr(b); draft.open = draft.open === n ? -1 : n; prices(); },
  step(b) { const i = draft.value.items[pr(b)]; touched(i.id); const s = i.amount >= 200 ? 5 : 1; i.amount = Math.max(0, +b.dataset.d > 0 ? Math.floor(i.amount + s) : Math.ceil(i.amount - s)); const f = b.parentNode.querySelector("input"); f.value = i.amount; f.style.width = f.value.length + .3 + "ch"; changed(); },
  from(b) { const i = draft.value.items[pr(b)]; i.from = !i.from; prices(); changed(); }, hide(b) { const i = draft.value.items[pr(b)]; i.hidden = !i.hidden; prices(); changed(); },
  up(b) { const n = pr(b), L = draft.value.items; [L[n - 1], L[n]] = [L[n], L[n - 1]]; draft.open = n - 1; prices(); changed(); }, rm(b) { draft.value.items.splice(pr(b), 1); draft.open = -1; prices(); changed(); toast("Removed. It stays on your site until you put this live."); },
  addp() { draft.value.items.push({ id: "", name: "", note: "", amount: 20, unit: "", from: false, hidden: false, group: "" }); draft.open = draft.value.items.length - 1; prices(); const f = $$(".pr .nme").pop(); f.focus(); changed(); },
  toggle(b) { const i = wk(b), w = draft.value.week; w[i] = w[i] ? null : [...(w.find(Boolean) || [540, 1020])]; if (draft.open === i) draft.open = -1; redraw(i); },
  fine(b) { const i = wk(b), was = draft.open; draft.open = was === i ? -1 : i; if (was > -1 && was !== i) redraw(was); redraw(i); },
  nudge(b) { const i = wk(b), w = draft.value.week[i], k = +b.dataset.k, m = w[k] + +b.dataset.d; w[k] = k ? Math.max(w[0] + 15, Math.min(1440, m)) : Math.min(w[1] - 15, Math.max(0, m)); if (w[0] < lo || w[1] > hi) { hours(); changed(); } else redraw(i); $(`.wk[data-i="${i}"] [data-k="${k}"][data-d="${b.dataset.d}"]`).focus({ preventScroll: true }); },
  copy(b) { const w = draft.value.week[wk(b)]; for (let i = 0; i < 5; i++) draft.value.week[i] = [...w]; draft.open = -1; hours(); changed(); },
  offn(b) { const d = b.closest(".off-d").dataset.d; draft.value.special = draft.value.special.filter(s => s.date !== d); hours(); changed(); },
  offy(b) { const o = b.closest(".off-d").dataset; touched(o.d); draft.value.special = [...draft.value.special.filter(s => s.date !== o.d), { date: o.d, label: o.l, open: null }].sort((a, c) => a.date.localeCompare(c.date)); hours(); changed(); },
  addoff() { const d = $("#nd").value; if (!d) return toast("Pick a date first."); touched(d); draft.value.special = [...draft.value.special.filter(s => s.date !== d), { date: d, label: "", open: null }].sort((a, c) => a.date.localeCompare(c.date)); hours(); changed(); },
  idea(b) { const t = $("#nt"); t.value = b.textContent; t.oninput({ target: t }); }, noticeoff() { draft.value.on = false; draft.value.text = ""; notice(); changed(); },
  photo(b) { const p = S.photos.find(x => x.id === b.dataset.id), d = document.createElement("div"); d.className = "view"; d.setAttribute("role", "dialog"); d.innerHTML = `<div style="display:flex;justify-content:space-between"><button class="back" data-a="close">${ic("back")}Back</button><button class="txt" data-a="prm" data-id="${p.id}">Take it down</button></div><div class="ph">${p.kind === "video" ? `<video src="${esc(p.url)}" controls playsinline></video>` : `<img src="${esc(p.url)}" alt="">`}</div><div><input id="cp" value="${esc(p.caption)}" maxlength="160" placeholder="Say what it is" aria-label="Words under the photo"><button class="btn a" style="width:100%" data-a="cap" data-id="${p.id}">Save</button></div>`; app.append(d); document.body.style.overflow = "hidden"; },
  async cap(b) { const p = S.photos.find(x => x.id === b.dataset.id), caption = $("#cp").value.trim(); await api("photo", { id: p.id, caption }); p.caption = caption; closeSheet(); photos(); show(); toast("Saved"); },
  async prm(b) { await api("photo", { id: b.dataset.id, op: "delete" }); S.photos = S.photos.filter(x => x.id !== b.dataset.id); closeSheet(); photos(); show(); toast("Taken down"); },
  async rv(b) { const r = S.reviews.find(x => x.id === b.dataset.id); await api("review", { id: r.id, status: b.dataset.s }); r.status = b.dataset.s; reviews(); show(true); toast(r.status === "live" ? "It's on your website" : "It's off your website"); },
  async askrv() { const text = `Hi, thanks for choosing ${S.site.name}. If you have a minute, would you leave us a review? ${S.site.googleReview || new URL(S.site.url, location.href).href}`; if (S.demo) return toast("Practice copy. The real one opens WhatsApp with a message and your review link."); try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast("Message copied. Paste it to your customer."); } } catch {} },
  // report and account
  mon: b => go("report/" + b.dataset.m), tip: b => b.dataset.g === "account" ? account() : go(b.dataset.g),
  async site(b) { site = b.dataset.s; S = null; closeSheet(); if (await load()) { history.replaceState(null, "", "#"); route(); } },
  async log() { const t = $("#wl").value.trim(); if (!t) return; const r = await api("work", { text: t }); S.work.unshift(r.item); for (const k in reps) delete reps[k]; closeSheet(); route(true); toast("Added to their report"); },
  async logoutAll(b) { if (b.dataset.sure) { await api("logout", { all: true }); return ACT.left(); } b.dataset.sure = 1; b.textContent = "Tap again to log out every phone and computer"; },
  async logout() { await api("logout", {}); ACT.left(); },
  left() { S = null; site = ""; try { localStorage.removeItem("sd-site"); } catch {} closeSheet(); login(); },
  async alerts() {
    if (await Notification.requestPermission() !== "granted") return toast("Alerts are blocked. Allow notifications for this app in your phone's settings.", 1);
    const k = (await api("push")).key, raw = Uint8Array.from(atob(k.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0)), reg = await navigator.serviceWorker.ready;
    const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw }); await api("push", { endpoint: s.endpoint }); closeSheet(); toast("Alerts are on");
  },
  async alertsoff() { const s = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription(); if (s) { await api("push", { endpoint: s.endpoint, off: true }); await s.unsubscribe(); } closeSheet(); toast("Alerts are off"); }
};
app.addEventListener("click", async e => { const b = e.target.closest("[data-a]"); if (!b || b.disabled) return; try { await ACT[b.dataset.a](b); } catch (x) { console.error(x); toast(x.message ? (x.code !== undefined || /signal/.test(x.message) || x.name === "Error" ? x.message : "That didn't work. Try again.") : "", 1); } });
app.addEventListener("input", e => {
  const f = e.target.dataset?.f, row = e.target.closest(".pr"); if (!f || !row) return;
  const i = draft.value.items[+row.dataset.n]; touched(i.id); i[f] = f === "amount" ? Math.max(0, parseFloat(e.target.value.replace(/[^\d.]/g, "")) || 0) : e.target.value;
  if (f === "amount") e.target.style.width = Math.max(1, e.target.value.length) + .3 + "ch"; changed();
});
document.addEventListener("keydown", e => { if (e.key === "Escape") closeSheet(); });

const INST = makeInstall({ sheet, closeSheet, toast, ic, demo: () => !!S?.demo, redraw: () => { if (S && !location.hash.slice(1)) route(true); } }); Object.assign(ACT, INST.act);
const KIT = { get S() { return S; }, $, app, esc, ic, one, money, api, toast, sheet, closeSheet, go, dm, first, calm, tabs, waiting, status, crm: () => CRM, redraw: () => location.hash.slice(1) ? route(true) : redrawHome() };
const DECK = makeDeck(KIT), CARD = makeCard(KIT); Object.assign(ACT, DECK.act, CARD.act);
const CRM = makeCrm({ get S() { return S; }, $, $$, app, esc, ic, one, money, api, toast, sheet, closeSheet, go, ago, dm, wd, at, first, intl, mobile, count, SRC, clock, tabs, person, waiting, cur, calm, ACT, party, csv, message: open, route: x => route(x), fresh: load });

/* ---------- moving around ---------- */
function redrawHome() { const y = scrollY; home(); scrollTo(0, y); }
let leaving = false;
function route(stay) {
  if (!S) return; closeSheet(); const [a, b, c, d] = location.hash.slice(1).split("/");
  if (!(a === "website" && b)) draft = null;
  if (a === "card") CARD.view(b);
  else if (S.site.crm && CRM.screens[a]) CRM.screens[a](b, c, d);
  else ({ enquiries: () => b ? enquiry(b) : enquiries(), website: () => b ? edit(b) : website(), report: () => reportView(b) })[a]?.() ?? (["enquiries", "website", "report"].includes(a) || home());
  if (!stay) scrollTo(0, 0);
}
addEventListener("hashchange", e => {
  if (leaving) { leaving = false; return; }
  if (draft && draft.was && draft.moved && ["prices", "hours", "notice"].includes(draft.key) && !same()) {      // don't lose changes by accident
    const to = location.hash.slice(1), k = draft.key; leaving = true; history.back(); setTimeout(() => leaving = false, 400);
    sheet(`<h2>You haven't put that live.</h2><p style="margin:14px 0 26px">Your website still shows the old ${{ prices: "prices", hours: "hours", notice: "notice" }[k]}.</p><button class="btn" style="width:100%" id="keep">Go back and finish</button><button class="btn o" style="width:100%;margin-top:10px" id="drop">Leave without changing</button>`);
    $("#keep").onclick = closeSheet; $("#drop").onclick = () => { draft = null; leaving = false; if (location.hash.slice(1) === to) route(); else location.hash = to; }; return;
  }
  route();
});
document.addEventListener("visibilitychange", async () => { if (document.hidden || !S || draft || /^#(quote|invoice|job)\/(new|.*edit)|^#(job|plan)/.test(location.hash) || document.activeElement?.matches("input,textarea") || $(".sheet,.view,.party")) return; const was = JSON.stringify([S.enquiries, S.reviews, S.content, S.crm, S.tasks]); if (await load() && JSON.stringify([S.enquiries, S.reviews, S.content, S.crm, S.tasks]) !== was) { for (const k in reps) delete reps[k]; route(true); } });
async function boot() { app.innerHTML = `<div class="load"></div>`; if (window.sdReady) await window.sdReady; if (await load()) route(); app.removeAttribute("aria-busy"); if ("serviceWorker" in navigator && S && !S.demo) navigator.serviceWorker.register("sw.js").catch(() => {}); }
boot();
