/* "Have you done this?" One job at a time: Yes or Later, then the next one. The jobs are worked out from what's in the app,
   plus whatever the owner adds. "Later", and a yes that nothing else records, are remembered in the tasks table. */
export function makeDeck(K) {
  const { $, app, esc, ic, one, money, api, toast, sheet, closeSheet, go, dm, first, calm } = K;
  const S = () => K.S, today = () => K.S.today, days = t => Math.floor((Date.now() - Date.parse(t)) / 864e5);
  let did = 0, back = null, busy = false;

  const row = id => S().tasks.find(t => t.id === id);
  const keep = item => { const l = S().tasks, i = l.findIndex(t => t.id === item.id); i < 0 ? l.push(item) : l[i] = item; };
  const task = async (op, d) => { const r = await api("task", { op, ...d }); if (r.item) keep(r.item); else S().tasks = S().tasks.filter(t => t.id !== d.id); return r; };
  const hidden = key => { const t = row(key); return !!t && t.due > today(); };
  const snooze = async (key, n) => { const had = !!row(key), was = row(key)?.due; await task("later", { id: key, days: n }); return had ? () => task("later", { id: key, days: 1 }) : () => task("delete", { id: key }); };

  function list() {
    if (S().role !== "owner") return [];
    const wait = K.waiting().reverse().map(e => ({ key: "x:enquiries/" + e.id, over: "New enquiry", ask: `Have you replied to ${first(e.name)}?`, sub: e.message || e.service || "They didn't leave a message.", go: "enquiries/" + e.id, open: "Reply now",
      yes: async () => { if (!(await K.status(e, "replied"))) throw Error(""); return ["Good. I'll ask if you got the job.", () => K.status(e, "new")]; } }));
    const own = S().tasks.filter(t => t.title && !t.done && t.due <= today()).sort((a, b) => a.due.localeCompare(b.due))
      .map(t => ({ key: t.id, own: 1, over: "Your own job", ask: t.title, sub: "", yes: async () => { await task("done", { id: t.id }); return ["Done. Off the list.", () => task("undone", { id: t.id })]; } }));
    const crm = S().site.crm ? K.crm().todo().map(([g, what, amount, sub, hot, q]) => ({ key: "x:" + g, over: hot ? "Needs you" : "Next", ask: q?.ask || what, amount, sub, go: g, open: q?.open || "Do it now", hot, yes: q && (async () => {
      if (q.later) return [q.said, await snooze("x:" + g, q.later)];
      return [q.said, await q.run()];
    }) })) : [];
    const reviews = S().reviews.filter(r => r.status === "pending").map(r => ({ key: "x:review/" + r.id, over: "New review", ask: `Have you read ${first(r.name)}'s review?`, sub: r.text, go: "website/reviews", open: "Read it" }));
    const asked = S().enquiries.filter(e => e.status === "replied" && days(e.replied_at || e.created_at) >= 2 && !(S().site.crm && S().crm.links[e.id]))
      .map(e => ({ key: "x:won/" + e.id, over: "Follow up", ask: `Did you get ${first(e.name)}'s job?`, sub: e.service || e.message, go: "enquiries/" + e.id, open: "Answer it" }));
    return [...wait, ...crm.filter(x => x.hot), ...own, ...crm.filter(x => !x.hot), ...reviews, ...asked].filter(x => !hidden(x.key));
  }

  function card(x) {
    return `<article class="card${x.hot ? " hot" : ""}" data-key="${esc(x.key)}"><p class="over">${x.over}${x.amount ? `<b>${x.amount}</b>` : ""}</p><h3>${esc(x.ask)}</h3>${x.sub ? `<p class="why">${esc(x.sub)}</p>` : ""}
      <div class="yn">${x.yes ? `<button class="yes" data-a="dyes">${ic("tick")}Yes, done</button>` : `<button class="yes" data-a="dopen">${x.open}</button>`}<button class="no" data-a="dlater">Later</button></div>
      ${x.yes && x.go ? `<button class="txt" data-a="dopen">${x.open}</button>` : x.own ? `<button class="txt" data-a="ddel">Remove it</button>` : ""}</article>`;
  }
  function inner() {
    const l = list(), x = l[0];
    return `<div class="in"><div class="deck-h"><h2>${x ? "Have you done this?" : "All done."}</h2><p>${did ? `${did} done` : ""}${did && x ? ", " : ""}${x ? `${l.length} to go` : ""}</p></div>
      ${x ? `<div class="stack s${Math.min(2, l.length - 1)}">${card(x)}</div>` : `<div class="clear">${ic("tick")}<p>Nothing waiting for you. Add anything you don't want to forget.</p></div>`}
      ${back ? `<button class="txt undo" data-a="dundo">Undo that one</button>` : ""}
      <div class="deck-f"><button class="btn o" data-a="dadd">${ic("plus")}Add a job</button><button class="btn o" data-a="dall">See them all</button></div></div>`;
  }
  const html = () => S().role === "owner" ? `<section class="deck" id="deck" aria-live="polite">${inner()}</section>` : "";
  const draw = () => { const d = $("#deck"); if (d) d.innerHTML = inner(); };
  const top = () => { const k = $("#deck .card")?.dataset.key; return list().find(x => x.key === k); };
  async function off(x, how, work) {                     // the card flies away, then the next one comes up
    if (busy || !x) return; busy = true;
    try {
      const [said, undo] = await work(); const c = $("#deck .card");
      if (c && !calm) await c.animate([{ transform: "none", opacity: 1 }, { transform: `translateX(${how * 110}%) rotate(${how * 9}deg)`, opacity: 0 }], { duration: 320, easing: "cubic-bezier(.5,0,.8,.4)", fill: "forwards" }).finished;
      back = undo ? { undo, yes: how > 0 } : null; if (how > 0) did++; K.redraw(); toast(said);
    } finally { busy = false; }
  }
  function add() {
    sheet(`<h2>Add a job</h2><p style="margin-top:10px">It stays here until you've done it.</p><form id="tf" novalidate><div class="fld"><label for="tt">What do you need to do?</label><input id="tt" name="title" maxlength="140" autocomplete="off" placeholder="Order more cloths"></div><div class="fld"><label for="td">Remind me from (leave empty for now)</label><input id="td" name="due" type="date" min="${today()}"></div><button class="btn a" style="width:100%;margin-top:28px">Add it</button></form>`);
    $("#tt").focus({ preventScroll: true });
    $("#tf").onsubmit = async e => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)); if (!v.title.trim()) return toast("Say what it is first.", 1); try { await task("add", v); closeSheet(); K.redraw(); toast(v.due > today() ? `Saved for ${dm(v.due)}` : "Added"); } catch (x) { toast(x.message, 1); } };
  }
  function all() {
    const l = list(), soon = S().tasks.filter(t => t.title && !t.done && t.due > today()).sort((a, b) => a.due.localeCompare(b.due)), done = S().tasks.filter(t => t.title && t.done).sort((a, b) => b.done.localeCompare(a.done)).slice(0, 20);
    const g = (h, n, body) => body ? `<div class="grp"><h2>${h}</h2><span>${n}</span></div>${body}` : "";
    sheet(`<h2>Your jobs</h2>${g("To do", l.length, l.map(x => x.go ? `<button class="row" data-a="goto" data-g="${esc(x.go)}"><strong>${esc(x.ask)}</strong><em>${x.amount || ic("next")}</em><p>${esc(x.sub || x.over)}</p></button>` : `<button class="row" data-a="dmine" data-id="${x.key}" data-op="done"><strong>${esc(x.ask)}</strong><em>Tick it</em></button>`).join(""))}
      ${g("Coming up", soon.length, soon.map(t => `<button class="row" data-a="dmine" data-id="${t.id}" data-op="done"><strong>${esc(t.title)}</strong><em>Tick it</em><p>From ${dm(t.due)}</p></button>`).join(""))}
      ${g("Done", done.length, done.map(t => `<button class="row was" data-a="dmine" data-id="${t.id}" data-op="undone"><strong>${esc(t.title)}</strong><em>Put back</em><p>${dm(t.done)}</p></button>`).join(""))}
      ${l.length || soon.length || done.length ? "" : `<p style="margin-top:18px">Nothing yet.</p>`}<button class="btn a" style="width:100%;margin-top:28px" data-a="dadd">${ic("plus")}Add a job</button>`);
  }

  const act = {
    dyes: () => { const x = top(); return off(x, 1, x.yes); },
    dlater: () => { const x = top(); return off(x, -1, async () => ["Back tomorrow.", x.own ? await (async () => { await task("later", { id: x.key, days: 1 }); return () => task("undone", { id: x.key }); })() : await snooze(x.key, 1)]); },
    dopen: () => { const x = top(); if (x?.go) go(x.go); },
    async ddel(b) { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "Tap again to remove it"; return; } const x = top(); await task("delete", { id: x.key }); back = null; K.redraw(); },
    async dundo() { const u = back; if (!u) return; back = null; await u.undo(); if (u.yes) did = Math.max(0, did - 1); K.redraw(); toast("Put back."); },
    dadd: add, dall: all,
    async dmine(b) { await task(b.dataset.op, { id: b.dataset.id }); K.redraw(); all(); }
  };
  return { html, act, list };
}
