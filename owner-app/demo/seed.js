/* Made-up records for the practice copy, always dated around today. Phone numbers are Ofcom's reserved drama numbers. */
const lday = t => new Date(t).toLocaleDateString("en-CA", { timeZone: "Europe/London" });
export function seed(base, tokenHash) {
  const now = Date.now(), iso = t => new Date(t).toISOString(), out = [], add = (t, o) => out.push([`INSERT INTO ${t}(${Object.keys(o).join(",")}) VALUES(${Object.keys(o).map(() => "?").join(",")})`, Object.values(o)]), H = 36e5, D = 864e5;
  let r = 20261; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, id = () => Array.from({ length: 16 }, () => Math.floor(rnd() * 16).toString(16)).join(""), S = "larkin-lather";
  add("sites", { slug: S, name: "Larkin & Lather", url: base.href + "site/", phone: "07700 900100", origins: JSON.stringify([base.origin]), theme: JSON.stringify({ ink: "#0b2a33", accent: "#ffd21f", onAccent: "#0b2a33", tint: "#e4f1f4", photo: base.href + "site/img/room.webp", focus: "42% 50%" }), crm: 1, created_at: iso(now - 80 * D) });
  add("members", { email: "you@example.com", site: S, name: "Sam", role: "owner" });
  add("sessions", { token_hash: tokenHash, email: "you@example.com", expires: 4e9, created_at: iso(now) });
  const E = [   // hours ago, name, message, service, price seen, source, status, value, hours to reply
    [1.3, "Priya Nair", "Hi! We have a 3-bed in Oakley. Could you do every other Friday, before the kids get home?", "Regular clean", 52, "google", "new"],
    [5, "Tom Ellery", "Moving out on the 9th and the oven is a horror show. Can you help?", "One-off deep clean", 120, "facebook", "new"],
    [27, "Marta Kowal", "I've got a holiday flat that needs doing between guests, usually Saturdays. Do you bring sheets or do I?", "Holiday-let changeover", 63, "google", "new"],
    [70, "Dev Anand", "How much for a one-off after builders? Dust everywhere.", "One-off deep clean", 98, "google", "replied", null, 2],
    [120, "Colette Barnes", "Can you do Tuesdays?", "Regular clean", 48, "direct", "won", 48, 1],
    [170, "Joan Whitlock", "My daughter found you. I'd like someone every week please, just downstairs.", "Regular clean", 38, "facebook", "won", 38, 3],
    [262, "Ravi Shah", "Two bathrooms, both bad. When could you come?", "One-off deep clean", 110, "google", "won", 125, 0.6],
    [330, "Beth Lyle", "Just checking prices for now, thanks.", "Regular clean", 48, "instagram", "lost", null, 5],
    [410, "Owen Pratt", "Letting agent here. Do you do end of tenancy?", "One-off deep clean", 140, "google", "won", 160, 1.4],
    [760, "Nadia Rahman", "Could you come before the in-laws arrive on Sunday?", "One-off deep clean", 98, "google", "won", 98, 7], [905, "Lewis Grant", "Do you do windows as well?", "Regular clean", 58, "facebook", "lost", null, 11],
    [1010, "Sheila Marsh", "Every fortnight please, three beds.", "Regular clean", 52, "direct", "won", 52, 6], [1190, "Kit Osei", "New baby, no time, please help!", "Regular clean", 48, "google", "won", 48, 3]
  ];
  for (const [h, name, message, service, quoted, source, status, value, reply] of E) { const t = now - h * H, rp = reply ? t + reply * H : null, n = name.length; add("enquiries", { id: id(), site: S, name, phone: "07700 900" + (110 + n * 7 + Math.floor(h) % 90), email: h % 2 ? name.split(" ")[0].toLowerCase() + "@example.com" : "", message, service, quoted, source, status, value: value ?? null, day: lday(t), created_at: iso(t), read_at: rp ? iso(rp) : null, replied_at: rp ? iso(rp) : null, closed_day: status === "won" || status === "lost" ? lday(Math.min(now, rp + 6 * H)) : null }); }
  const src = [["google", .52], ["facebook", .2], ["direct", .13], ["instagram", .08], ["nextdoor", .07]];
  for (let d = 75; d >= 0; d--) {
    const t = now - d * D, day = lday(t), wk = new Date(t).getUTCDay(), v = Math.max(2, Math.round((9 + (75 - d) * .13) * (wk === 0 ? .7 : wk === 1 ? 1.35 : 1) * (.65 + rnd() * .7) * (d === 11 ? 2.3 : 1))), per = {};
    for (let i = 0; i < v; i++) { let x = rnd(), k = "direct"; for (const [n, p] of src) { if ((x -= p) < 0) { k = n; break; } } per[k] = (per[k] || 0) + 1; }
    add("hits", { site: S, day, kind: "visit", name: "all", n: v }); for (const k in per) add("hits", { site: S, day, kind: "source", name: k, n: per[k] });
    if (rnd() < .5) add("hits", { site: S, day, kind: "tap", name: "whatsapp", n: 1 + Math.floor(rnd() * 2) }); if (rnd() < .3) add("hits", { site: S, day, kind: "tap", name: "call", n: 1 });
  }
  const p = (id, name, amount, unit, note = "", group = "") => ({ id, name, note, amount, unit, from: false, hidden: false, group }), save = (key, v) => add("content", { site: S, key, json: JSON.stringify(v), updated_at: iso(now - 9 * D) });
  save("prices", { items: [p("regular", "Regular clean", 19, "an hour", "weekly or fortnightly"), p("deep", "One-off deep clean", 23, "an hour", "top to bottom"), p("changeover", "Holiday-let changeover", 21, "an hour", "between guests"), p("oven", "Inside the oven", 25, "", "", "extras"), p("fridge", "Inside the fridge", 12, "", "", "extras"), p("windows", "Inside windows", 20, "", "", "extras"), p("ironing", "Ironing", 15, "", "", "extras")] });
  save("hours", { week: [[480, 1080], [480, 1080], [480, 1080], [480, 1080], [480, 1020], [540, 780], null], special: [] });
  save("notice", { text: "", on: false, until: "" });
  add("reviews", { id: id(), site: S, name: "Jo (sample)", role: "", stars: 5, text: "This is a sample review. Put it live and look at the website.", day: lday(now - 9 * H), created_at: iso(now - 9 * H) });
  [["after", "Shower, after one visit"], ["kitchen", "Kitchen in Overton"], ["made", "Ready for the next guests"], ["bath", ""]].forEach(([f, caption], i) => add("media", { id: id(), site: S, kind: "photo", ct: "image/webp", caption, src: base.href + `site/img/${f}.webp`, day: lday(now - (6 + i * 13) * D), created_at: iso(now - (6 + i * 13) * D) }));
  [[2, "Checked the site on an iPhone and an Android"], [8, "Put your new kitchen photo on the home page"], [15, "Added “Holiday-let changeover” to your prices"], [34, "Answered a review on your Google profile with you"], [41, "Made the call button bigger"]].forEach(([d, text]) => add("worklog", { id: id(), site: S, day: lday(now - d * D), text }));
  save("card", { on: true, name: "Sam Larkin", job: "Owner, Larkin & Lather", phone: "07700 900100", email: "sam@example.com", line: "Regular, one-off and holiday-let cleaning around Basingstoke." });
  [["Order more microfibre cloths", 0], ["Ring about the van insurance renewal", 0], ["Put January's gift voucher post on Facebook", 0], ["Book the carpet cleaner's service", 9]].forEach(([title, n], i) => add("tasks", { site: S, id: id(), title, due: lday(now + n * D), created_at: iso(now - (20 - i) * H) }));
  money(add, id, now, S);
  out.push(["UPDATE enquiries SET customer=(SELECT id FROM customers c WHERE c.name=enquiries.name)", []], ["UPDATE customers SET phone=COALESCE((SELECT phone FROM enquiries e WHERE e.customer=customers.id), phone)", []]);
  return out;
}

/* customers, diary, quotes and invoices for the same made-up company */
function money(add, id, now, S) {
  const D = 864e5, iso = t => new Date(t).toISOString(), d = n => lday(now + n * D), tok = () => id() + id(), C = {}, at = n => iso(now + n * D);
  add("business", { site: S, json: JSON.stringify({ legal: "Sam Larkin", address: "14 Example Street\nBasingstoke RG21 0AA", bank: "S Larkin", sort: "00-00-00", account: "12345678", days: 7, vat: "", company: "" }), updated_at: at(-70), updated_by: "you@example.com" });
  [["Colette Barnes", "3 Mill Lane, Overton", "direct", -118], ["Joan Whitlock", "Rose Cottage, Oakley", "facebook", -7], ["Ravi Shah", "22 Kings Road, Basingstoke", "google", -11], ["Owen Pratt", "Pratt Lettings, 8 Church Street", "google", -150], ["Nadia Rahman", "5 Elm Close, Hook", "google", -140], ["Sheila Marsh", "41 Station Road, Whitchurch", "direct", -120], ["Kit Osei", "Flat 6, The Old Bakery", "google", -100], ["Dev Anand", "17 Barton Drive, Chineham", "google", -3]]
    .forEach(([name, address, source, n], i) => { C[name.split(" ")[0]] = id(); add("customers", { id: C[name.split(" ")[0]], site: S, name, phone: "07700 900" + (201 + i), email: i % 2 ? "" : name.split(" ")[0].toLowerCase() + "@example.com", address, note: name[0] === "J" ? "Key is with next door. Cat must stay in." : "", source, created_at: at(n) }); });
  let no = 1000; const inv = (who, what, total, day, paid, how = "bank") => { const i = id(); no++; add("invoices", { id: i, site: S, customer: C[who], no, bill_to: JSON.stringify({ name: who }), lines: JSON.stringify([{ what, qty: 1, price: total }]), total, supplied: d(day), day: d(day), due: d(day + 7), sent_day: d(day), paid_day: paid === null ? null : d(day + paid), how: paid === null ? null : how, token: tok(), created_at: at(day) }); return i; };
  const job = (who, title, amount, day, o = {}) => add("jobs", { id: id(), site: S, customer: C[who], title, day: day === null ? "" : d(day), time: "", amount, status: day !== null && day < 0 ? "done" : "booked", created_at: at(-20), ...o });
  // the past five months, then what's owed now
  [[-150, "Owen", "End of tenancy clean", 160, 9], [-140, "Nadia", "One-off deep clean", 98, 4], [-126, "Owen", "End of tenancy clean", 175, 14], [-118, "Colette", "Regular clean", 48, 1], [-104, "Colette", "Regular clean", 48, 2], [-101, "Owen", "End of tenancy clean", 160, 12], [-97, "Sheila", "Regular clean", 52, 3], [-90, "Colette", "Regular clean", 48, 1], [-83, "Sheila", "Regular clean", 52, 3], [-78, "Kit", "Regular clean", 48, 2], [-76, "Colette", "Regular clean", 48, 1], [-69, "Sheila", "Regular clean", 52, 5], [-66, "Owen", "End of tenancy clean", 190, 11], [-62, "Colette", "Regular clean", 48, 1], [-55, "Sheila", "Regular clean", 52, 3], [-52, "Nadia", "One-off deep clean", 110, 6], [-48, "Colette", "Regular clean", 48, 1], [-41, "Sheila", "Regular clean", 52, 2], [-38, "Owen", "End of tenancy clean", 180, 10], [-34, "Colette", "Regular clean", 48, 1], [-27, "Sheila", "Regular clean", 52, 3], [-20, "Colette", "Regular clean", 48, 1], [-13, "Sheila", "Regular clean", 52, 2], [-10, "Joan", "Regular clean", 38, 0]]
    .forEach(([day, who, t, n, p]) => { const i = inv(who, t, n, day, p); job(who, t, n, day, { invoice: i }); });
  job("Ravi", "One-off deep clean", 125, -13, { invoice: inv("Ravi", "One-off deep clean", 125, -13, null) }); job("Owen", "End of tenancy clean", 160, -4, { invoice: inv("Owen", "End of tenancy clean", 160, -4, null) }); job("Joan", "Regular clean", 38, -3);
  job("Colette", "Regular clean", 48, 0, { time: "09:30", repeat: "fortnight" }); job("Joan", "Regular clean", 38, 4, { time: "13:00", repeat: "week" }); job("Sheila", "Regular clean", 52, 1, { time: "10:00", repeat: "fortnight" }); job("Owen", "End of tenancy clean", 170, 6, { time: "08:30" });
  // monthly invoices: one has just been made and is waiting to be sent, one goes out by itself later in the month
  const [yr, mo, dy] = d(0).split("-").map(Number), later = new Date(Date.UTC(yr, mo, Math.min(dy, 28), 12)).toISOString().slice(0, 10);
  const plan = (who, what, amount, start, next, auto) => { const i = id(); add("plans", { id: i, site: S, customer: C[who], what, amount, start: d(start), next: next ? d(next) : later, auto, created_at: at(start - 1) }); return i; };
  const hall = plan("Owen", "Shared hallway clean", 60, 0, 0, 0); no++; add("invoices", { id: id(), site: S, customer: C.Owen, no, bill_to: JSON.stringify({ name: "Owen" }), lines: JSON.stringify([{ what: "Shared hallway clean", qty: 1, price: 60 }]), total: 60, supplied: d(0), day: d(0), due: d(7), plan: hall, token: tok(), created_at: at(0) });
  plan("Kit", "Window clean", 25, 12, 12, 1);
  let qn = 0; const quote = (who, what, total, sent, status, seen) => { const i = id(); add("quotes", { id: i, site: S, customer: C[who], no: ++qn, lines: JSON.stringify(what), total, status, day: d(sent), sent_day: d(sent), until: d(sent + 30), decided_day: status === "yes" || status === "no" ? d(sent + 2) : null, decided_by: status === "yes" ? "them" : null, seen_at: seen ? at(sent + 1) : null, token: tok(), created_at: at(sent) }); return i; };
  [["Owen", 160, -152, "yes"], ["Nadia", 98, -142, "yes"], ["Colette", 48, -120, "yes"], ["Sheila", 52, -99, "yes"], ["Kit", 48, -80, "yes"], ["Kit", 210, -60, "no"], ["Nadia", 240, -45, "no"], ["Ravi", 125, -16, "yes"]].forEach(([w, n, s, r]) => quote(w, [{ what: "Clean", qty: 1, price: n }], n, s, r, 1));
  quote("Dev", [{ what: "After-builders clean", qty: 1, price: 98 }, { what: "Inside windows", qty: 1, price: 20 }], 118, -5, "sent", 1);
  const y = quote("Nadia", [{ what: "One-off deep clean", qty: 1, price: 115 }], 115, -2, "yes", 1); job("Nadia", "One-off deep clean", 115, null, { quote: y });
}
