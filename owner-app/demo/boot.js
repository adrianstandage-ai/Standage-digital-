/* Practice copy: the real server code runs inside the browser with a small SQLite database kept on this device.
   Nothing is sent anywhere. The practice app and the practice website share the database, so a change in one shows in the other. */
import worker from "./src/worker.js";
import { d1 } from "./demo/d1.js";
import { seed } from "./demo/seed.js";
import { sha } from "./src/util.js";
const here = new URL(".", import.meta.url), KEY = "sd-practice-3", VER = KEY + ":v", TOKEN = "d".repeat(64);
let SQL, db, ver = "";
const b64 = u => { let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const save = () => { ver = String(Date.now()) + Math.random(); try { localStorage.setItem(KEY, b64(db.export())); localStorage.setItem(VER, ver); } catch { console.warn("This device has no room left for the practice copy"); } };
const open = () => { const s = localStorage.getItem(KEY); ver = localStorage.getItem(VER) || ""; if (s) { db?.close(); db = new SQL.Database(Uint8Array.from(atob(s), c => c.charCodeAt(0))); return true; } return false; };
function all(sql, args) { if (!args.length && /^(BEGIN|COMMIT|ROLLBACK)/.test(sql)) { db.exec(sql); return []; } const st = db.prepare(sql), out = []; try { st.bind(args); while (st.step()) out.push(st.getAsObject()); } finally { st.free(); } return out; }
const pics = "sd-practice-pic-";
const env = {
  DEMO: true, MAIL_MODE: "log", APP_URL: here.href, SALT: "practice", DB: d1(all, sql => { if (!/^\s*SELECT/i.test(sql)) save(); }),
  MEDIA_URL: id => localStorage.getItem(pics + id) || "",
  MEDIA: { async put(k, blob) { const u = await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(blob); }); localStorage.setItem(pics + k.split("/").pop(), u); }, async delete(k) { localStorage.removeItem(pics + k.split("/").pop()); } }
};
export async function reset() { Object.keys(localStorage).filter(k => /^sd-/.test(k)).forEach(k => localStorage.removeItem(k)); location.hash = ""; location.reload(); }
window.sdReady = (async () => {
  const mod = {}; new Function("module", "exports", await (await fetch(new URL("demo/sql-wasm.js", here))).text())(mod, {});
  SQL = await (mod.exports.default || mod.exports)({ locateFile: () => new URL("demo/sql-wasm.wasm", here).href });
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });
  if (!open() || (localStorage.getItem(KEY + ":day") || "") < new Date(Date.now() - 3 * 864e5).toLocaleDateString("en-CA", { timeZone: "Europe/London" })) {      // new, or gone stale: start afresh
    Object.keys(localStorage).filter(k => k.startsWith(pics)).forEach(k => localStorage.removeItem(k));
    db = new SQL.Database(); db.exec(await (await fetch(new URL("demo/schema.sql", here))).text());
    for (const [q, a] of seed(here, await sha(TOKEN))) all(q, a.map(v => v === undefined ? null : v));
    localStorage.setItem(KEY + ":day", day); save();
  }
})();
window.sdFetch = async (u, o = {}) => {
  await window.sdReady;
  if ((localStorage.getItem(VER) || "") !== ver) open();                 // the other page changed something
  const url = new URL(u, location.href); url.pathname = "/" + url.pathname.replace(here.pathname, "").replace(/^\//, "");
  const h = new Headers(); for (const [k, v] of Object.entries(o.headers || {})) h.set(k, v);
  if (sessionStorage.getItem("sd-out") !== "1") h.set("cookie", "sd_app=" + TOKEN); h.set("origin", location.origin); h.set("user-agent", "practice");
  if (o.body?.size) h.set("content-length", String(o.body.size));
  const req = { url: url.href, method: o.method || "GET", headers: h, body: o.body ?? null, text: async () => String(o.body ?? "") };
  if (url.pathname === "/api/logout") { sessionStorage.setItem("sd-out", "1"); return Response.json({ ok: true }); }
  if (url.pathname === "/api/login") return Response.json({ ok: true });
  if (url.pathname === "/api/code") { sessionStorage.removeItem("sd-out"); return Response.json({ ok: true }); }        // any 8 numbers work here
  const wait = []; const r = await worker.fetch(req, env, { waitUntil: p => wait.push(p) }); await Promise.allSettled(wait); return r;
};
document.addEventListener("click", e => { if (e.target.closest("[data-reset]")) reset(); });
