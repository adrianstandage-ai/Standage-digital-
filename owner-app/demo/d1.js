/* The small part of Cloudflare's database API the app uses, on top of any SQLite: `all(sql, args)` runs one statement and returns rows.
   Lets the real server code run in tests (Node) and in the practice copy (inside the browser). */
export function d1(all, after = () => {}) {
  const st = (sql, args = []) => ({
    bind: (...a) => st(sql, a.map(v => v === undefined ? null : typeof v === "boolean" ? +v : v)),
    _run: () => all(sql, args),
    async all() { const results = all(sql, args); after(sql); return { results }; },
    async first() { const r = all(sql, args); after(sql); return r[0] || null; },
    async run() { all(sql, args); after(sql); return { success: true }; }
  });
  return { prepare: s => st(s), async batch(l) { all("BEGIN", []); try { const r = l.map(s => ({ results: s._run() })); all("COMMIT", []); after("UPDATE"); return r; } catch (e) { all("ROLLBACK", []); throw e; } } };
}
