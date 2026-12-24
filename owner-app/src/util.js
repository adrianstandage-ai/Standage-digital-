/* Small helpers shared by every part of the owner app. */
export const json = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store", ...h } });
export const fail = (error, s = 400) => json({ ok: false, error }, s);
export const hex = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map(b => b.toString(16).padStart(2, "0")).join(""); };
export const sha = async s => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, "0")).join("");
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const str = (v, n) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, n);
export const num = (v, lo, hi) => { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo; };
export const money = v => { v = Number(v) || 0; return "£" + v.toLocaleString("en-GB", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }); };
export const londonDay = (t = Date.now()) => new Date(t).toLocaleDateString("en-CA", { timeZone: "Europe/London" });   // YYYY-MM-DD
export const isEmail = s => /^[^@\s<>"]{1,64}@[^@\s<>"]{1,190}\.[^@\s<>"]{2,}$/.test(s);
export const parse = (s, d) => { try { return JSON.parse(s) ?? d; } catch { return d; } };
export async function body(request, max = 20000) {
  const t = await request.text();
  if (t.length > max) return null;
  const o = parse(t, null);
  return o && typeof o === "object" && !Array.isArray(o) ? o : null;
}
/* True while the caller is under the limit. Counts live in the database, so they hold across Cloudflare's servers. */
export async function allow(env, key, max, seconds) {
  const now = Math.floor(Date.now() / 1000);
  const r = await env.DB.prepare("INSERT INTO limits(key,n,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET n=CASE WHEN expires<? THEN 1 ELSE n+1 END, expires=CASE WHEN expires<? THEN excluded.expires ELSE expires END RETURNING n").bind(key, now + seconds, now, now).first();
  return r.n <= max;
}
/* The visitor's address is only ever kept scrambled, with a word that changes daily. */
export const who = async (request, env) => (await sha(londonDay() + (env.SALT || "sd") + (request.headers.get("cf-connecting-ip") || "x"))).slice(0, 24);
