/* Goes on a client's website, just before </body>:
     <script src="https://APP/site.js" data-site="their-slug" defer></script>
   Then mark up the page. Whatever is already written in the page stays if our server can't be reached.
     data-sd="open"            "Open now, until 6pm"
     data-sd="hours"           the week, as rows
     data-sd="prices"          the price list (data-group="..." for one part of it)
     data-sd-price="id"        one price, e.g. £19
     data-sd="notice"          the notice; hidden when there isn't one
     data-sd="reviews" / "photos"
     data-sd-item="id"         on your own rows, so the app can point at the one being changed
     <form data-sd="enquiry">  fields: name, phone, email, message, service, quoted
     <form data-sd="review">   fields: name, stars, text
     data-sd-area="prices|hours|notice|photos|reviews"   what the app scrolls to while the owner edits
   SD.send({name, phone, email, service, message}) sends an enquiry from a form with its own script; gives back {ok}.
   Fires "sd:content" on document with the details, for pages that work prices out themselves. No cookies. */
(function () {
  "use strict";
  var DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], me = document.currentScript;
  function clock(m) { var h = Math.floor(m / 60) % 24, x = m % 60; return (h % 12 || 12) + (x ? "." + (x < 10 ? "0" : "") + x : "") + (h < 12 ? "am" : "pm"); }
  function money(v) { v = +v || 0; return "£" + v.toLocaleString("en-GB", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
  function iso(d) { return d.toISOString().slice(0, 10); }
  function on(hours, day) {            // the times for one date (YYYY-MM-DD): days off win over the normal week
    var s = (hours.special || []).filter(function (x) { return x.date === day; })[0];
    return s ? { open: s.open, label: s.label } : { open: hours.week[(new Date(day + "T12:00:00Z").getUTCDay() + 6) % 7] };
  }
  function state(hours, t) {
    if (!hours) return null;
    var p = {}; new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(t || new Date()).forEach(function (x) { p[x.type] = x.value; });
    var day = p.year + "-" + p.month + "-" + p.day, now = +p.hour * 60 + +p.minute, a = on(hours, day);
    if (a.open && now >= a.open[0] && now < a.open[1]) return { open: true, text: "Open now, until " + clock(a.open[1]) };
    if (a.open && now < a.open[0]) return { open: false, text: "Opens at " + clock(a.open[0]) };
    for (var i = 1; i < 15; i++) {
      var d = iso(new Date(Date.parse(day + "T12:00:00Z") + i * 864e5)), b = on(hours, d);
      if (b.open) return { open: false, text: "Closed. Opens " + (i === 1 ? "tomorrow" : i < 7 ? DAYS[(new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7] : new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })) + " at " + clock(b.open[0]) };
    }
    return { open: false, text: "Closed for now" };
  }
  window.SD = { clock: clock, money: money, state: state, on: on, days: DAYS };
  if (!me || !me.dataset.site) return;

  var app = new URL(me.src).origin, slug = me.dataset.site, get = function (u, o) { return (window.sdFetch || window.fetch.bind(window))(app + "/p/" + slug + "/" + u, o); };
  var preview = window.parent !== window && /[?&]sd-preview=1/.test(location.search), last = {};
  function all(s, f) { Array.prototype.forEach.call(document.querySelectorAll(s), f); }
  function el(tag, text, cls) { var e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }
  function post(u, d) { return get(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(d) }).then(function (r) { return r.json(); }); }
  function row(a, b, cls, id) { var r = el("div", "", "sd-row" + (cls ? " " + cls : "")); r.append(a, b); if (id) r.dataset.sdItem = id; return r; }

  function show(c) {
    last = c;
    if (c.prices && c.prices.length) {
      all("[data-sd-price]", function (e) { var i = c.prices.filter(function (x) { return x.id === e.dataset.sdPrice; })[0]; if (i) e.textContent = (i.from ? "from " : "") + money(i.amount); });
      all('[data-sd="prices"]', function (e) {
        e.replaceChildren.apply(e, c.prices.filter(function (i) { return !e.dataset.group || i.group === e.dataset.group; }).map(function (i) {
          var n = el("span", i.name, "sd-name"); if (i.note) n.append(el("small", i.note));
          var v = el("b", (i.from ? "from " : "") + money(i.amount), "sd-amount"); if (i.unit) v.append(el("small", i.unit));
          return row(n, v, "", i.id);
        }));
      });
    }
    if (c.hours) {
      var st = state(c.hours);
      all('[data-sd="open"]', function (e) { e.textContent = st.text; e.dataset.open = st.open; });
      var today = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" }), ti = (new Date(today + "T12:00:00Z").getUTCDay() + 6) % 7;
      all('[data-sd="hours"]', function (e) {
        var rows = c.hours.week.map(function (w, i) { return row(el("span", DAYS[i]), el("b", w ? clock(w[0]) + " to " + clock(w[1]) : "Closed"), i === ti ? "sd-today" : "", "d" + i); });
        (c.hours.special || []).filter(function (s) { return s.date >= today; }).slice(0, 4).forEach(function (s) {
          var d = new Date(s.date + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
          rows.push(row(el("span", (s.label ? s.label + ", " : "") + d), el("b", s.open ? clock(s.open[0]) + " to " + clock(s.open[1]) : "Closed"), "sd-special", s.date));
        });
        e.replaceChildren.apply(e, rows);
      });
    }
    all('[data-sd="notice"]', function (e) { e.textContent = c.notice || ""; e.hidden = !c.notice; });
    if (c.reviews) all('[data-sd="reviews"]', function (e) {
      e.replaceChildren.apply(e, c.reviews.map(function (r) { var f = el("figure", "", "sd-review"), s = el("div", "★★★★★".slice(0, r.stars), "sd-stars"); s.setAttribute("role", "img"); s.setAttribute("aria-label", r.stars + " out of 5"); f.append(s, el("blockquote", r.text), el("figcaption", r.name + (r.role ? ", " + r.role : ""))); return f; }));
      e.hidden = !c.reviews.length;
    });
    if (c.photos) all('[data-sd="photos"]', function (e) {
      e.replaceChildren.apply(e, c.photos.slice(0, +e.dataset.max || 12).map(function (p) {
        var f = el("figure", "", "sd-photo"), i = document.createElement(p.kind === "video" ? "video" : "img"); i.src = p.url;
        if (p.kind === "video") { i.controls = true; i.playsInline = true; i.preload = "metadata"; } else { i.alt = p.caption || ""; i.loading = "lazy"; }
        f.append(i); if (p.caption) f.append(el("figcaption", p.caption)); return f;
      }));
      e.hidden = !c.photos.length;
    });
    document.dispatchEvent(new CustomEvent("sd:content", { detail: c }));
  }
  var loaded = get("site").then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(show).catch(function () {});

  function source() {
    var q = new URLSearchParams(location.search), s = (q.get("utm_source") || q.get("from") || "").toLowerCase(), h = "", known = ["google", "facebook", "instagram", "tiktok", "whatsapp", "nextdoor", "linkedin", "qr"];
    try { h = document.referrer ? new URL(document.referrer).hostname : ""; } catch (e) {}
    if (h === location.hostname) h = "";
    var hit = known.filter(function (k) { return s === k || h.indexOf(k + ".") > -1; })[0] || (/(^|\.)fb\./.test(h) ? "facebook" : "");
    return hit || (h ? "other" : "direct");
  }
  window.SD.send = function (d) { return preview ? Promise.resolve({ ok: false }) : post("enquiry", Object.assign({ source: src }, d)); };
  var src = "direct";
  try { src = sessionStorage.getItem("sd-src") || ""; } catch (e) {}
  if (!src) { src = source(); try { sessionStorage.setItem("sd-src", src); } catch (e) {} if (!preview) post("hit", { visit: 1, source: src }).catch(function () {}); }
  if (!preview) document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href]"); if (!a) return;
    var u = a.href, t = /^tel:/.test(u) ? "call" : /wa\.me|api\.whatsapp/.test(u) ? "whatsapp" : /^mailto:/.test(u) ? "email" : /maps\.|\/maps/.test(u) ? "map" : "";
    if (t) post("hit", { tap: t }).catch(function () {});
  });

  document.addEventListener("submit", function (e) {
    var f = e.target, k = f.dataset && f.dataset.sd; if (k !== "enquiry" && k !== "review") return;
    e.preventDefault(); if (preview || f.dataset.busy) return;
    var d = { source: src }, say = f.querySelector("[data-sd-say]") || f.appendChild(el("p", "", "sd-say")); say.setAttribute("role", "status");
    new FormData(f).forEach(function (v, n) { d[n] = v; });
    f.dataset.busy = 1; say.textContent = "Sending...";
    post(k, d).then(function (r) {
      delete f.dataset.busy;
      if (r.ok) { f.reset(); say.textContent = f.dataset.thanks || (k === "review" ? "Thank you. It goes on the site once it's been read." : "Thank you. We'll be in touch soon."); f.dispatchEvent(new CustomEvent("sd:sent", { bubbles: true })); }
      else say.textContent = r.error === "contact" ? "Please add your name and a phone number or email." : r.error === "email" ? "That email doesn't look right. Can you check it?" : r.error === "missing" ? "Please add your name, some stars and a few words." : r.error === "slow" ? "That's a lot of messages. Please try again in an hour, or ring us." : "That didn't send. Please try again.";
    }).catch(function () { delete f.dataset.busy; say.textContent = "No signal? That didn't send. Please try again."; });
  });

  if (preview) {      // the owner is editing: show their changes here before anyone else sees them
    window.addEventListener("message", function (e) {
      if (e.origin !== app || e.source !== window.parent || !e.data || e.data.sd !== "draft") return;
      var c = Object.assign({}, last, e.data.content); show(c);
      if (!e.data.scroll) return;
      // go to the very thing being changed, or else to the top of that part of the page
      var t = e.data.item && document.querySelector('[data-sd-item="' + CSS.escape(e.data.item) + '"]'), a = document.querySelector('[data-sd-area="' + e.data.area + '"]');
      var h = t || (a && (a.querySelector("h1,h2,h3") || a)); if (!h || !h.getClientRects().length) return;
      window.scrollTo({ top: Math.max(0, h.getBoundingClientRect().top + window.scrollY - (t ? (e.data.height || 260) / 2 - h.offsetHeight / 2 : 18)), behavior: "instant" });
      if (t && t.animate && !matchMedia("(prefers-reduced-motion:reduce)").matches) t.animate([{ outline: "4px solid #1b6fd0", outlineOffset: "0px" }, { outline: "4px solid #1b6fd000", outlineOffset: "6px" }], 900);
    });
    loaded.then(function () { window.parent.postMessage({ sd: "ready" }, app); });
  }
})();
