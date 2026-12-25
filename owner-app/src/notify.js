/* Emails and phone alerts. A failed email or alert never loses the enquiry: it is saved first. */
import { parse, esc } from "./util.js";
const wrap = html => `<div style="font:19px/1.5 system-ui,Arial,sans-serif;color:#0b2a33;max-width:540px">${html}</div>`;
/* Until the sending address is set up (MAIL_MODE "resend"), emails only reach Adrian, so nothing may promise to email a customer. */
export const reaches = env => env.MAIL_MODE !== "service";
/* Says whether it went. as: {from, reply}, for an email that goes to a client's customer in the client's name. */
export async function mail(env, to, subject, text, html, as = {}) {
  if (env.MAIL_MODE === "log") { console.log(`MAIL to ${to}: ${subject}\n${text}`); return true; }
  if (env.MAIL_MODE === "service") { const r = await env.MAILER.send({ to, subject, text, html: wrap(html) }); if (!r.ok) console.error("mail not sent:", r.error); return !!r.ok; }
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + env.RESEND_API_KEY },
    body: JSON.stringify({ from: as.from ? env.MAIL_FROM.replace(/^[^<]*(?=<)/, `"${as.from.replace(/["\\\r\n<>]/g, "")}" `) : env.MAIL_FROM, ...(as.reply ? { reply_to: as.reply } : {}), to: [to], subject, text, html: wrap(html) })
  });
  if (!r.ok) console.error("mail failed", r.status, (await r.text().catch(() => "")).slice(0, 200));
  return r.ok;
}
export const button = (href, label) => `<p style="margin:24px 0"><a href="${esc(href)}" style="display:block;text-align:center;background:#0b2a33;color:#fff;font-weight:700;font-size:20px;padding:18px;border-radius:14px;text-decoration:none">${esc(label)}</a></p>`;
export const owners = async (env, site) => (await env.DB.prepare("SELECT email FROM members WHERE site=? AND role='owner'").bind(site).all()).results.map(r => r.email);

const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64s = s => b64u(new TextEncoder().encode(s));
export async function vapid(env) {
  const get = async () => parse((await env.DB.prepare("SELECT value FROM meta WHERE key='vapid'").first())?.value, null);
  let k = await get();
  if (!k) {
    const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    k = { priv: await crypto.subtle.exportKey("jwk", kp.privateKey), pub: b64u(await crypto.subtle.exportKey("raw", kp.publicKey)) };
    await env.DB.prepare("INSERT OR IGNORE INTO meta(key,value) VALUES('vapid',?)").bind(JSON.stringify(k)).run();
    k = await get();
  }
  return k;
}
/* The alert itself carries no details. The phone wakes, then asks the app what's new behind the login. */
export async function push(env, site) {
  const { results } = await env.DB.prepare("SELECT endpoint FROM push_subs WHERE site=?").bind(site).all();
  if (!results.length) return;
  const k = await vapid(env), key = await crypto.subtle.importKey("jwk", k.priv, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  await Promise.all(results.map(async ({ endpoint }) => {
    try {
      const un = b64s(JSON.stringify({ typ: "JWT", alg: "ES256" })) + "." + b64s(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: env.APP_URL || "https://standagedigital.co.uk" }));
      const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(un));
      const r = await fetch(endpoint, { method: "POST", headers: { TTL: "86400", Urgency: "high", Authorization: `vapid t=${un}.${b64u(sig)}, k=${k.pub}` } });
      if (r.status === 404 || r.status === 410) await env.DB.prepare("DELETE FROM push_subs WHERE endpoint=?").bind(endpoint).run();
    } catch (e) { console.error("push", String(e)); }
  }));
}
