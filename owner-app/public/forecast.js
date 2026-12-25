/* The money rules, with no screen and no database in them, so the same file serves every app.
   (`node demo/share.mjs <folder>` writes it out as a plain script with `var Forecast` for apps that can't load modules.)
   Dates are plain YYYY-MM-DD, months YYYY-MM, amounts pounds.
   invoices {amount, due, paid}                      paid: the day it was paid, or empty
   work     {amount, day, repeat, end}               booked and not invoiced yet. repeat: "", "week", "fortnight", "month". day "" means no date yet. end: last day of a repeat, if there is one
   quotes   {amount, monthly, sent, status, chance, month}   status: new, talking, quoted (or sent), won (or yes), lost (or no). chance 0 to 1 and month are the owner's own view, if they gave one
   A forecast is an estimate. "agreed" is money already promised. "likely" is quotes that aren't answered yet, cut down by their chance of a yes. */
const noon = d => new Date(d + "T12:00:00Z"), iso = d => d.toISOString().slice(0, 10), sum = a => Math.round(a.reduce((t, x) => t + (+x || 0), 0) * 100) / 100;
export const plus = (d, n) => { const x = noon(d); x.setUTCDate(x.getUTCDate() + n); return iso(x); };
export const addMonths = (m, n) => iso(new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1, 12))).slice(0, 7);
export const gap = (a, b) => Math.round((noon(b) - noon(a)) / 864e5);
/* The next date of a repeat. Monthly keeps the day of the month it started on, or the last day of a shorter month. */
export function nextDay(day, repeat, startDay = +day.slice(8)) {
  if (repeat === "week") return plus(day, 7);
  if (repeat === "fortnight") return plus(day, 14);
  const m = addMonths(day.slice(0, 7), 1), last = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate();
  return `${m}-${String(Math.min(startDay, last)).padStart(2, "0")}`;
}
export const GUESS = { new: .1, talking: .3, quoted: .6 }, ENOUGH = 8, STALE = 60;      // starting guesses, used until enough quotes have had an answer
const STAGE = { sent: "quoted", yes: "won", no: "lost" };

export function forecast({ today, invoices = [], work = [], quotes = [] }, { back = 5, ahead = 3 } = {}) {
  const now = today.slice(0, 7), months = Array.from({ length: back + 1 + ahead }, (_, i) => ({ month: addMonths(now, i - back), paid: 0, agreed: 0, likely: 0 }));
  const at = m => months.find(x => x.month === m), put = (day, k, n) => { const r = at((day < today ? today : day).slice(0, 7)); if (r) r[k] += +n || 0; };
  for (const i of invoices) { if (i.paid) { const r = at(i.paid.slice(0, 7)); if (r) r.paid += +i.amount || 0; } else put(i.due || today, "agreed", i.amount); }
  const edge = months[months.length - 1].month + "-31";
  for (const w of work) {
    let d = w.day || plus(today, 30); const start = +d.slice(8), end = w.end && w.end < edge ? w.end : edge; put(d, "agreed", w.amount);
    if (w.repeat && w.day) for (let k = 0; k < 400; k++) { d = nextDay(d, w.repeat, start); if (d > end) break; if (d >= today) put(d, "agreed", w.amount); }
  }
  const all = quotes.map(q => ({ ...q, status: STAGE[q.status] || q.status })), year = plus(today, -365), told = all.filter(q => (q.status === "won" || q.status === "lost") && (q.sent || "") >= year), yes = told.filter(q => q.status === "won").length;
  const guess = told.length < ENOUGH, rate = guess ? GUESS.quoted : yes / told.length;
  const waiting = all.filter(q => q.status in GUESS && !(q.sent && gap(q.sent, today) > STALE && !q.month)), open = waiting.filter(q => +q.amount > 0 || +q.monthly > 0), unpriced = waiting.length - open.length;
  let own = 0;
  for (const q of open) {
    const mine = q.chance !== undefined && q.chance !== null && q.chance !== "", c = mine ? Math.min(1, Math.max(0, +q.chance || 0)) : q.status === "quoted" ? rate : GUESS[q.status]; if (mine) own++;
    let m = q.month || plus(q.sent || today, 30).slice(0, 7); if (m < now) m = now;
    const r = at(m); if (r) r.likely += (+q.amount || 0) * c;
    if (+q.monthly > 0) for (const x of months) if (x.month >= m) x.likely += q.monthly * c;
  }
  for (const r of months) { r.paid = sum([r.paid]); r.agreed = sum([r.agreed]); r.likely = Math.round(r.likely); }
  const owed = invoices.filter(i => !i.paid), late = owed.filter(i => i.due < today), pct = Math.round(rate * 100), bits = [], n = (k, a, b) => `${k} ${k === 1 ? a : b}`;
  if (owed.length) bits.push(n(owed.length, "unpaid invoice", "unpaid invoices"));
  if (work.length) bits.push(n(work.length, "booked job", "booked jobs") + (work.some(w => w.repeat) ? ", with regulars carrying on" : ""));
  if (open.length) bits.push(`${n(open.length, "open quote", "open quotes")}, ` + (own === open.length ? "counted at the chance you gave each one" : guess ? `counted at a starting guess (${pct}% for a sent quote) until ${ENOUGH} have had an answer` : `counted at ${pct}%, because ${yes} of your last ${told.length} said yes`));
  const list = bits.length > 1 ? bits.slice(0, -1).join("; ") + "; and " + bits[bits.length - 1] : bits[0];
  return { months, now: back, soFar: months[back].paid, owed: sum(owed.map(i => i.amount)), late: sum(late.map(i => i.amount)), owing: owed.length, lateCount: late.length, open: sum(open.map(q => q.amount)), openCount: open.length, unpriced, rate, guess, answered: told.length,
    basis: (list ? `An estimate, not a promise. Based on ${list}.` : "Nothing to go on yet. Book a job or send a quote and this fills in.") + (unpriced ? ` ${n(unpriced, "one with no price is", "with no price are")} left out.`.replace("1 one", "One") : "") };
}
