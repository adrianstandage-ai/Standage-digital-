/* Made-up records for the practice copy, always dated around today. Phone numbers are Ofcom's reserved drama numbers. */
const lday = t => new Date(t).toLocaleDateString("en-CA", { timeZone: "Europe/London" });
export function seed(base, tokenHash) {
  const now = Date.now(), iso = t => new Date(t).toISOString(), out = [], add = (t, o) => out.push([`INSERT INTO ${t}(${Object.keys(o).join(",")}) VALUES(${Object.keys(o).map(() => "?").join(",")})`, Object.values(o)]), H = 36e5, D = 864e5;
  let r = 20261; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, id = () => Array.from({ length: 16 }, () => Math.floor(rnd() * 16).toString(16)).join(""), S = "larkin-lather";
  add("sites", { slug: S, name: "Larkin & Lather", url: base.href + "site/", phone: "07700 900100", origins: JSON.stringify([base.origin]), theme: JSON.stringify({ ink: "#0b2a33", accent: "#ffd21f", onAccent: "#0b2a33", tint: "#e4f1f4", photo: base.href + "site/img/room.webp", focus: "42% 50%" }), created_at: iso(now - 80 * D) });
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
  add("reviews", { id: id(), site: S, name: "Sample customer", role: "", stars: 5, text: "This is a sample review. Put it live and look at the website.", day: lday(now - 9 * H), created_at: iso(now - 9 * H) });
  [["after", "Shower, after one visit"], ["kitchen", "Kitchen in Overton"], ["made", "Ready for the next guests"], ["bath", ""]].forEach(([f, caption], i) => add("media", { id: id(), site: S, kind: "photo", ct: "image/webp", caption, src: base.href + `site/img/${f}.webp`, day: lday(now - (6 + i * 13) * D), created_at: iso(now - (6 + i * 13) * D) }));
  [[2, "Checked the site on an iPhone and an Android"], [8, "Put your new kitchen photo on the home page"], [15, "Added “Holiday-let changeover” to your prices"], [34, "Answered a review on your Google profile with you"], [41, "Made the call button bigger"]].forEach(([d, text]) => add("worklog", { id: id(), site: S, day: lday(now - d * D), text }));
  return out;
}
