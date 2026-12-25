import { test } from "node:test"; import assert from "node:assert/strict"; import { createRequire } from "node:module"; import { mkdtempSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path"; import { execFileSync } from "node:child_process";
import { forecast, nextDay } from "../public/forecast.js";
const today = "2026-12-24", m = (f, k) => f.months.find(x => x.month === k);
test("repeats: monthly keeps its day through short months, and stops at an end date", () => {
  assert.equal(nextDay("2027-01-31", "month"), "2027-02-28"); assert.equal(nextDay("2027-02-28", "month", 31), "2027-03-31"); assert.equal(nextDay("2026-12-28", "week"), "2027-01-04");
  const f = forecast({ today, work: [{ amount: 35, day: "2026-12-31", repeat: "month", end: "2027-02-28" }] }); assert.deepEqual(["2026-12", "2027-01", "2027-02", "2027-03"].map(k => m(f, k).agreed), [35, 35, 35, 0]);
});
test("paid, owed and late", () => {
  const f = forecast({ today, invoices: [{ amount: 100, due: "2026-12-10", paid: "2026-12-12" }, { amount: 50, due: "2026-11-01" }, { amount: 70.5, due: "2027-01-05" }] });
  assert.equal(f.soFar, 100); assert.equal(m(f, "2026-12").agreed, 50); assert.equal(m(f, "2027-01").agreed, 70.5); assert.equal(f.owed, 120.5); assert.equal(f.late, 50); assert.equal(m(f, "2026-11").agreed, 0);
});
test("quotes: a starting guess, then what really happens, or the owner's own view; no price is left out", () => {
  let f = forecast({ today, quotes: [{ amount: 100, sent: "2026-12-20", status: "sent" }, { status: "new" }, { amount: 1000, sent: "2026-09-01", status: "sent" }] });
  assert.equal(m(f, "2027-01").likely, 60); assert.ok(f.guess); assert.equal(f.unpriced, 1); assert.match(f.basis, /starting guess/); assert.match(f.basis, /One with no price is left out/);
  const done = Array.from({ length: 8 }, (_, i) => ({ amount: 10, sent: "2026-10-01", status: i < 2 ? "yes" : "no" })); f = forecast({ today, quotes: [...done, { amount: 100, sent: "2026-12-20", status: "quoted" }] });
  assert.equal(m(f, "2027-01").likely, 25); assert.match(f.basis, /2 of your last 8/);
  f = forecast({ today, quotes: [{ amount: 100, monthly: 35, status: "talking", chance: .5, month: "2027-02" }] }, { ahead: 4 }); assert.deepEqual(["2027-01", "2027-02", "2027-03", "2027-04"].map(k => m(f, k).likely), [0, 68, 18, 18]);
});
test("nothing yet gives no made-up numbers", () => { const f = forecast({ today }); assert.ok(f.months.every(x => !x.paid && !x.agreed && !x.likely)); assert.match(f.basis, /Nothing to go on yet/); });
test("the plain-script copy gives the same answers", () => { const d = mkdtempSync(join(tmpdir(), "f-")); execFileSync(process.execPath, [new URL("../demo/share.mjs", import.meta.url).pathname, d]); const F = createRequire(import.meta.url)(join(d, "forecast.js")), x = { today, invoices: [{ amount: 9, due: today }], quotes: [{ amount: 5, status: "sent", sent: today }] }; assert.deepEqual(F.forecast(x), forecast(x)); });
