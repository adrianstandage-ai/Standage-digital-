/* The owner's business card: a page a customer can save to their phone. It only exists once the owner has turned it on. */
import { esc, parse } from "./util.js";
import { loadContent } from "./content.js";
import { qrSvg } from "../public/qr.js";

const HEAD = { "cache-control": "no-store", "x-robots-tag": "noindex", "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin" };
const PAGE = { ...HEAD, "content-type": "text/html;charset=utf-8", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' https: data:; font-src 'self'; base-uri 'none'; frame-ancestors 'none'" };
const hex = (v, d) => /^#[0-9a-f]{6}$/i.test(v || "") ? v : d;
const vc = s => String(s || "").replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\r?\n/g, "\\n");

export async function handleCard(request, env, url) {
  const m = url.pathname.match(/^\/c\/([a-z0-9-]{1,60})(\.vcf|\/qr\.svg)?$/);
  if (!m || request.method !== "GET") return new Response("Not found", { status: 404, headers: HEAD });
  const [, slug, part] = m, site = await env.DB.prepare("SELECT name,url,theme FROM sites WHERE slug=?").bind(slug).first();
  const c = site && (await loadContent(env, slug)).content.card;
  if (!c?.on) return new Response("This card isn't switched on.", { status: 404, headers: { ...HEAD, "content-type": "text/plain;charset=utf-8" } });
  const self = new URL("c/" + slug, (env.APP_URL || url.origin + "/").replace(/\/?$/, "/")).href;
  const web = site.url ? new URL(site.url, self) : null; if (web) web.searchParams.set("from", "qr");

  if (part === "/qr.svg") return new Response(qrSvg(self), { headers: { ...HEAD, "content-type": "image/svg+xml" } });
  if (part) {
    const parts = c.name.split(/\s+/), last = parts.length > 1 ? parts.pop() : "";
    const lines = ["BEGIN:VCARD", "VERSION:3.0", `N:${vc(last)};${vc(parts.join(" "))};;;`, `FN:${vc(c.name)}`, `ORG:${vc(site.name)}`, c.job && `TITLE:${vc(c.job)}`,
      c.phone && `TEL;TYPE=CELL:${vc(c.phone)}`, c.email && `EMAIL:${vc(c.email)}`, site.url && `URL:${vc(new URL(site.url, self).href)}`, c.line && `NOTE:${vc(c.line)}`, "END:VCARD"];
    return new Response(lines.filter(Boolean).join("\r\n") + "\r\n", { headers: { ...HEAD, "content-type": "text/vcard;charset=utf-8", "content-disposition": `attachment; filename="${slug}.vcf"` } });
  }
  const t = parse(site.theme, {}), ink = hex(t.ink, "#0b2a33"), accent = hex(t.accent, "#ffd21f"), on = hex(t.onAccent, "#0b2a33"), num = c.phone.replace(/\s/g, "");
  let wa = num.replace(/[^\d+]/g, ""); wa = wa.startsWith("+") ? wa.slice(1) : wa.startsWith("0") ? "44" + wa.slice(1) : wa;
  const pic = /^(https?:\/\/|\/)[^"'()\s]+$/.test(t.photo || "") ? t.photo : "";
  const btn = (href, label, cls = "", more = "") => `<a class="b ${cls}" href="${esc(href)}"${more}>${label}</a>`;
  return new Response(`<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="${ink}"><title>${esc(c.name)}, ${esc(site.name)}</title><style>
@font-face{font-family:B;src:url(/f/bricolage.woff2) format("woff2");font-weight:200 800;font-stretch:75% 100%}
*{box-sizing:border-box;margin:0}body{font:19px/1.45 B,system-ui,sans-serif;background:${ink};color:#fff}main{max-width:520px;margin:auto;min-height:100vh;display:flex;flex-direction:column}
.pic{height:44vh;min-height:250px;background:${accent}}.pic img{width:100%;height:100%;object-fit:cover;display:block;object-position:${esc(/^[\d% .a-z]{1,30}$/i.test(t.focus || "") ? t.focus : "50% 50%")}}
.who{background:${accent};color:${on};margin-top:-44px;position:relative;padding:58px 24px 26px;clip-path:polygon(0 32px,100% 0,100% 100%,0 100%)}.who p{font-weight:700;font-size:20px}
h1{font-size:clamp(56px,17vw,92px);font-weight:800;font-stretch:80%;letter-spacing:-.05em;line-height:.9;margin:0 0 14px;overflow-wrap:anywhere}
.in{padding:24px 24px 8px;display:grid;gap:12px}.line{font-size:22px;line-height:1.35;margin-bottom:8px}
.b{display:flex;align-items:center;justify-content:center;min-height:62px;border-radius:14px;box-shadow:inset 0 0 0 2px #fff;color:#fff;font-weight:700;font-size:21px;text-decoration:none}
.b.save{background:${accent};color:${on};box-shadow:none;font-size:24px;min-height:72px}.two{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.qr{margin:26px auto 8px;width:min(230px,62vw)}.qr svg{display:block;width:100%;border-radius:14px}.small{text-align:center;font-size:16px;opacity:.75;padding:0 24px 40px}
</style></head><body><main><div class="pic">${pic ? `<img src="${esc(pic)}" alt="">` : ""}</div><div class="who"><h1>${esc(c.name)}</h1><p>${esc(c.job || site.name)}</p>${c.job && !c.job.includes(site.name) ? `<p>${esc(site.name)}</p>` : ""}</div>
<div class="in">${c.line ? `<p class="line">${esc(c.line)}</p>` : ""}${btn(`/c/${slug}.vcf`, "Save to your phone", "save")}${num ? `<div class="two">${btn("tel:" + num, "Call")}${btn("https://wa.me/" + wa, "WhatsApp", "", ' target="_blank" rel="noopener"')}</div>` : ""}${c.email ? btn("mailto:" + c.email, "Email") : ""}${web ? btn(web.href, "See our website", "", ' target="_blank" rel="noopener"') : ""}</div>
<div class="qr">${qrSvg(self)}</div><p class="small">Point another phone's camera here to pass this card on.</p></main></body></html>`, { headers: PAGE });
}
