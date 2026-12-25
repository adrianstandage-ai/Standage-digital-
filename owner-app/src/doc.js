/* The page a customer sees for a quote or an invoice: /d/<32 random letters and numbers>. No login, so the address is the key.
   It shows that one document and nothing else about anybody. */
import { esc, money, parse, allow, who, londonDay, sha } from "./util.js";
import { loadBusiness, answer, digits } from "./crm.js";
import { session } from "./auth.js";
import { mail, owners, push, button } from "./notify.js";
const HEAD = { "content-type": "text/html;charset=utf-8", "cache-control": "no-store", "referrer-policy": "same-origin", "x-robots-tag": "noindex", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; img-src https: data:; style-src 'unsafe-inline'; font-src 'self'; script-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'" };
const long = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }), hexed = c => /^#[0-9a-f]{6}$/i.test(c || "");
// "same-origin" above, not "no-referrer": with that one the browser hides where the Yes button was pressed, and it would be refused
const PEEK = /bot|crawl|spider|preview|facebookexternalhit|whatsapp|telegram|slack|discord|skype|curl/i;      // apps that fetch a link to draw its preview

const shell = (s, title, main, status = 200) => {
  const t = parse(s?.theme, {}), v = (k, d) => hexed(t[k]) ? t[k] : d;
  return new Response(`<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title><meta property="og:title" content="${esc(title)}"><style>
@font-face{font-family:B;src:url(/f/bricolage.woff2) format("woff2");font-weight:200 800;font-stretch:75% 100%}
:root{--ink:${v("ink", "#0b2a33")};--accent:${v("accent", "#ffd21f")};--on:${v("onAccent", "#0b2a33")};--tint:${v("tint", "#e4f1f4")}}
*{box-sizing:border-box;margin:0}body{font:19px/1.45 B,system-ui,sans-serif;color:var(--ink);background:#fff}.in{max-width:700px;margin:auto;padding:0 22px}
header{background:var(--accent);color:var(--on);padding:26px 0 58px;clip-path:polygon(0 0,100% 0,100% calc(100% - 26px),0 100%)}header p{font-weight:700;font-size:21px}
h1{font-size:clamp(74px,23vw,150px);font-weight:800;font-stretch:80%;letter-spacing:-.055em;line-height:.9;margin:34px 0 14px;overflow-wrap:anywhere}h2{font-size:32px;font-weight:800;font-stretch:84%;letter-spacing:-.03em;line-height:1.05}
.meta{display:grid;grid-template-columns:auto 1fr;gap:4px 18px;padding:26px 0;font-size:18px}.meta dt{opacity:.72}.meta dd{margin:0;white-space:pre-line;overflow-wrap:anywhere}
.l{display:grid;grid-template-columns:1fr auto;gap:2px 16px;padding:16px 0;border-bottom:2px solid #0b2a3326;font-size:21px}.l b{font-variant-numeric:tabular-nums}.l small{font-size:17px;opacity:.72}.l span{overflow-wrap:anywhere}.l.t{border-bottom:4px solid var(--ink);font-weight:800;font-size:26px}
.note{white-space:pre-line;padding:24px 0;overflow-wrap:anywhere}.act{background:var(--tint);padding:38px 0 44px;margin-top:36px}.act h2+*{margin-top:18px}
button,.b{display:flex;align-items:center;justify-content:center;width:100%;min-height:62px;border:0;border-radius:14px;background:var(--ink);color:#fff;font:700 21px/1.1 B,system-ui;text-decoration:none;cursor:pointer;margin-top:12px}.o{background:none;color:inherit;box-shadow:inset 0 0 0 2px currentColor}
:focus-visible{outline:3px solid #1b6fd0;outline-offset:3px}.pay{font-size:24px;line-height:1.35}.pay b{font-size:28px;letter-spacing:.02em}footer{padding:34px 0 60px;font-size:16px;opacity:.8;white-space:pre-line}
@media print{.no{display:none!important}header{clip-path:none;padding:20px 0;print-color-adjust:exact;-webkit-print-color-adjust:exact}h1{font-size:64px;margin:12px 0}.act{print-color-adjust:exact;-webkit-print-color-adjust:exact;padding:20px 0}}
</style></head><body>${main}<script src="/doc.js"></script></body></html>`, { status, headers: HEAD });
};
const gone = () => shell(null, "Not found", `<header><div class="in"><h1 style="font-size:52px">This page isn't here any more.</h1></div></header><div class="in" style="padding-top:30px"><p>Ask the business that sent it for a new link.</p></div>`, 404);

export async function handleDoc(request, env, url, ctx) {
  const m = url.pathname.match(/^\/d\/([a-f0-9]{32})$/); if (!m) return gone();
  const db = env.DB, day = londonDay(), key = m[1];
  if (!(await allow(env, "doc:" + await who(request, env), 120, 3600))) return new Response("Too many tries. Please wait a little.", { status: 429 });
  let d = await db.prepare("SELECT q.*,c.name AS cname,c.address AS caddr FROM quotes q LEFT JOIN customers c ON c.id=q.customer AND c.site=q.site WHERE q.token=?").bind(key).first(); const quote = !!d;
  d ||= await db.prepare("SELECT * FROM invoices WHERE token=?").bind(key).first(); if (!d) return gone();
  const s = await db.prepare("SELECT slug,name,url,phone,theme,crm FROM sites WHERE slug=?").bind(d.site).first(); if (!s?.crm) return gone();
  const b = await loadBusiness(env, d.site), version = quote ? (await sha(d.lines + "|" + d.total)).slice(0, 24) : "";

  if (request.method === "POST") {
    if (request.headers.get("origin") !== url.origin) return new Response("Please open the link again.", { status: 403 });
    const saw = (await request.formData().catch(() => null))?.get("saw");      // which version of the quote they pressed yes on. If it's changed since, they see the new one first
    if (quote && saw === version && d.until >= day && await answer(env, d.site, d.id, true, "them", d)) ctx.waitUntil((async () => {
      await push(env, d.site); const link = `${env.APP_URL}/#quote/${d.id}`;
      for (const to of await owners(env, d.site)) await mail(env, to, `${d.cname} said yes to ${money(d.total)}`, `${d.cname} said yes to your quote for ${money(d.total)}.\n\nBook it in: ${link}`, `<p style="font-size:30px;font-weight:800;line-height:1.1">${esc(d.cname)} said yes to ${money(d.total)}</p>${button(link, "Book it in")}`);
    })());
    return new Response(null, { status: 303, headers: { location: url.pathname, "cache-control": "no-store" } });
  }
  if (request.method !== "GET") return new Response(null, { status: 405 });
  if (!d.seen_at && !PEEK.test(request.headers.get("user-agent") || "")) {
    const me = await session(request, env);                       // the owner looking at their own quote doesn't count as the customer seeing it
    if (!me?.sites.some(x => x.site === d.site)) await db.prepare(`UPDATE ${quote ? "quotes" : "invoices"} SET seen_at=? WHERE id=?`).bind(new Date().toISOString(), d.id).run();
  }
  const to = quote ? { name: d.cname || "", address: d.caddr || "" } : parse(d.bill_to, {}), L = parse(d.lines, []), vat = b.vat ? Math.round(d.total / 6 * 100) / 100 : 0, wa = /^447/.test(digits(s.phone));
  const rows = L.map(l => `<div class="l"><span>${esc(l.what)}${l.qty !== 1 ? `<br><small>${l.qty} x ${money(l.price)}</small>` : ""}</span><b>${money(l.qty * l.price)}</b></div>`).join("") + (vat ? `<div class="l"><span>Before VAT</span><b>${money(d.total - vat)}</b></div><div class="l"><span>VAT at 20%</span><b>${money(vat)}</b></div>` : "") + `<div class="l t"><span>Total</span><b>${money(d.total)}</b></div>`;
  const ask = t => s.phone ? `<a class="b o no" href="${wa ? `https://wa.me/${digits(s.phone)}?text=${encodeURIComponent(t)}` : `tel:${esc(s.phone.replace(/\s/g, ""))}`}">Ask a question</a>` : "", print = `<button class="o no" data-print>Save or print</button>`;
  const foot = `<footer class="in">${esc([b.legal && b.legal !== s.name ? `${b.legal}, trading as ${s.name}` : s.name, b.address, b.company && "Company number " + b.company, b.vat && "VAT number " + b.vat, s.phone].filter(Boolean).join("\n"))}</footer>`;
  if (quote) {
    const no = "Q" + d.no, act = d.status === "yes" ? `<h2>You said yes. Thank you.</h2><p>${esc(s.name)} will be in touch to sort out the day.</p>` : d.status === "no" ? `<h2>This quote is closed.</h2><p>If you've changed your mind, just get in touch.</p>` : d.until < day ? `<h2>This quote ran out on ${long(d.until)}.</h2><p>Get in touch and we'll check the price for you.</p>` : `<h2>Happy with that?</h2><form method="post" class="no"><input type="hidden" name="saw" value="${version}"><button>Yes, go ahead</button></form>`;
    return shell(s, `Quote from ${s.name}`, `<header><div class="in"><p>${esc(s.name)}</p><h1>${money(d.total)}</h1><p>Quote for ${esc(to.name)}</p></div></header><main><div class="in"><dl class="meta"><dt>Quote</dt><dd>${no}</dd><dt>Date</dt><dd>${long(d.sent_day || d.day)}</dd><dt>Good until</dt><dd>${long(d.until)}</dd></dl>${rows}${d.note ? `<p class="note">${esc(d.note)}</p>` : ""}</div><section class="act"><div class="in">${act}${ask(`Hi, I have a question about quote ${no}.`)}${print}</div></section></main>${foot}`);
  }
  const late = !d.paid_day && d.due < day, act = d.off_day ? `<h2>This invoice was cancelled.</h2><p>There's nothing to pay.</p>` : d.paid_day ? `<h2>Paid on ${long(d.paid_day)}. Thank you.</h2>` : `<h2>${late ? `This was due on ${long(d.due)}.` : `Please pay by ${long(d.due)}.`}</h2><p class="pay">Bank transfer to<br><b>${esc(b.bank)}</b><br>Sort code <b>${esc(b.sort)}</b><br>Account <b>${esc(b.account)}</b><br>Reference <b>${d.no}</b></p>`;
  return shell(s, `${d.paid_day ? "Receipt" : "Invoice"} from ${s.name}`, `<header><div class="in"><p>${esc(s.name)}</p><h1>${money(d.total)}</h1><p>${d.off_day ? "Cancelled invoice" : d.paid_day ? "Receipt" : "Invoice"} ${d.no}</p></div></header><main><div class="in"><dl class="meta"><dt>For</dt><dd>${esc([to.name, to.address].filter(Boolean).join("\n"))}</dd><dt>Invoice date</dt><dd>${long(d.day)}</dd><dt>Work done</dt><dd>${long(d.supplied)}</dd></dl>${rows}${d.note ? `<p class="note">${esc(d.note)}</p>` : ""}</div><section class="act"><div class="in">${act}${ask(`Hi, I have a question about invoice ${d.no}.`)}${print}</div></section></main>${foot}`);
}
