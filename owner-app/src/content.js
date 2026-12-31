/* What an owner can change on their own site. Everything is checked here before it is saved. */
import { str, num, parse, isEmail } from "./util.js";
export const KEYS = ["prices", "hours", "notice", "card"];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const span = v => { if (!Array.isArray(v)) return null; const a = Math.round(num(v[0], 0, 1435)), b = Math.round(num(v[1], 5, 1440)); return b > a ? [a, b] : null; };

export function clean(key, v) {
  if (!v || typeof v !== "object") return null;
  if (key === "prices") {
    if (!Array.isArray(v.items)) return null;
    const seen = new Set(), items = [];
    for (const i of v.items.slice(0, 80)) {
      const name = str(i?.name, 80); if (!name) continue;
      let id = str(i.id, 40).toLowerCase().replace(/[^a-z0-9-]/g, "") || name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "item";
      const base = id; let k = 2; while (seen.has(id)) id = base + "-" + k++;
      seen.add(id);
      items.push({ id, name, note: str(i.note, 120), amount: Math.round(num(i.amount, 0, 99999) * 100) / 100, unit: str(i.unit, 30), from: !!i.from, hidden: !!i.hidden, group: str(i.group, 40) });
    }
    return { items };
  }
  if (key === "hours") {
    if (!Array.isArray(v.week) || v.week.length !== 7) return null;
    const special = (Array.isArray(v.special) ? v.special : []).slice(0, 60)
      .filter(s => DAY.test(s?.date || "")).map(s => ({ date: s.date, label: str(s.label, 60), open: span(s.open) }))
      .sort((a, b) => a.date.localeCompare(b.date)).filter((s, i, l) => !i || l[i - 1].date !== s.date);
    return { week: v.week.map(span), special };          // week[0] is Monday; null means shut
  }
  if (key === "notice") return { text: str(v.text, 160), on: !!v.on && !!str(v.text, 160), until: DAY.test(v.until || "") ? v.until : "" };
  if (key === "card") {                              // the business card at /c/<site>. Nothing is public until `on`
    const email = str(v.email, 120), o = { on: !!v.on, name: str(v.name, 60), job: str(v.job, 60), phone: str(v.phone, 30).replace(/[^\d+ ()-]/g, ""), email: isEmail(email) ? email : "", line: str(v.line, 140) };
    return o.name && (o.phone || o.email) && (o.email || !email) ? o : null;
  }
  return null;
}
export async function loadContent(env, site) {
  const { results } = await env.DB.prepare("SELECT key,json,updated_at FROM content WHERE site=?").bind(site).all();
  const o = { prices: { items: [] }, hours: null, notice: { text: "", on: false, until: "" }, card: null }, at = {};
  for (const r of results) if (KEYS.includes(r.key)) { o[r.key] = parse(r.json, o[r.key]); at[r.key] = r.updated_at; }
  return { content: o, at };
}
const put = (env, site, key, val, by) => env.DB.prepare("INSERT INTO content(site,key,json,updated_at,updated_by) VALUES(?,?,?,?,?) ON CONFLICT(site,key) DO UPDATE SET json=excluded.json,updated_at=excluded.updated_at,updated_by=excluded.updated_by").bind(site, key, val, new Date().toISOString(), by);
export async function saveContent(env, site, key, value, by) {
  await env.DB.batch([
    env.DB.prepare("INSERT INTO content_history(site,key,json,at) SELECT site,key,json,updated_at FROM content WHERE site=? AND key=?").bind(site, key),
    put(env, site, key, JSON.stringify(value), by),
    env.DB.prepare("DELETE FROM content_history WHERE site=? AND key=? AND id NOT IN (SELECT id FROM content_history WHERE site=? AND key=? ORDER BY id DESC LIMIT 20)").bind(site, key, site, key)
  ]);
}
export async function undoContent(env, site, key, by) {
  const h = await env.DB.prepare("SELECT id,json FROM content_history WHERE site=? AND key=? ORDER BY id DESC LIMIT 1").bind(site, key).first();
  if (!h) return false;
  await env.DB.batch([put(env, site, key, h.json, by), env.DB.prepare("DELETE FROM content_history WHERE id=?").bind(h.id)]);
  return true;
}
