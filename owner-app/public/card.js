/* The owner's business card, from their side: show it, send it, change what's on it. */
import { qrSvg } from "./qr.js";
export function makeCard(K) {
  const { $, app, esc, ic, api, toast, sheet, closeSheet, go } = K;
  const S = () => K.S, link = () => new URL("c/" + S().site.slug, location.href.split("#")[0]).href;
  const page = async () => (await (window.sdFetch || fetch)("c/" + S().site.slug)).text();
  const strip = () => S().role !== "owner" ? "" : `<a class="cardrow" href="#card">${S().content.card?.on ? `<span class="q">${qrSvg(link())}</span>` : `<span class="q off">${ic("plus")}</span>`}<span><b>Your business card</b>${S().content.card?.on ? "Show it, and they save you to their phone" : "Make it, and customers save you to their phone"}</span></a>`;

  function view(sub) {
    if (S().role !== "owner") return go("");
    const c = S().content.card;
    if (!c?.on || sub === "edit") return edit(c);
    app.innerHTML = K.tabs("") + `<main class="cardpg"><div class="in"><a class="back" href="#">${ic("back")}Home</a><h1>Your card.</h1><p>Let them point their camera at this.</p><div class="bigqr">${qrSvg(link())}</div><p class="nm">${esc(c.name)}<br><span>${esc(S().site.name)}</span></p>
      <button class="btn a" data-a="ksee">See what they get</button><button class="btn o" data-a="ksend">Send it to someone</button><p class="acts"><button class="txt" data-a="kedit">Change what's on it</button><button class="txt" data-a="koff">Switch it off</button></p></div></main>`;
  }
  function edit(c) {
    const s = S(), v = c || { name: s.person || s.site.name, job: "", phone: s.site.phone || "", email: s.email, line: "" };
    const f = (id, label, val, type = "text", max = 60) => `<div class="fld"><label for="k-${id}">${label}</label><input id="k-${id}" name="${id}" type="${type}" maxlength="${max}" value="${esc(val)}" autocomplete="off"></div>`;
    app.innerHTML = K.tabs("") + `<main class="in pg"><a class="back" href="#">${ic("back")}Home</a><h1>Your card.</h1><p style="margin-top:14px">Only what you put here goes on it. Anyone with the link can see it.</p><form id="kf" novalidate>${f("name", "Your name", v.name)}${f("job", "What you do", v.job)}${f("phone", "Phone", v.phone, "tel", 30)}${f("email", "Email", v.email, "email", 120)}${f("line", "One line about your work", v.line, "text", 140)}<button class="btn a" style="width:100%;margin-top:30px">${c?.on ? "Save changes" : "Make my card"}</button></form></main>`;
    $("#kf").onsubmit = async e => { e.preventDefault(); const value = { ...Object.fromEntries(new FormData(e.target)), on: true }; try { const r = await api("content", { key: "card", value }); s.content.card = r.value; go("card"); scrollTo(0, 0); toast("Your card is ready"); } catch (x) { toast(x.code === "format" ? "Add your name, and a phone number or an email." : x.message, 1); } };
  }
  async function see() {
    const h = (await page()).replaceAll("/f/bricolage", new URL("f/bricolage", location.href.split("#")[0]).href);
    sheet(`<h2>What they get</h2><iframe class="peek" title="Your card"></iframe>`);
    const f = $(".peek");
    f.onload = () => f.contentDocument?.addEventListener("click", async e => {       // inside the preview, "Save" saves and nothing else leaves the page
      const a = e.target.closest("a"); if (!a) return; e.preventDefault();
      if (!a.classList.contains("save")) return toast("That button works on their phone.");
      const r = await (window.sdFetch || fetch)(`c/${S().site.slug}.vcf`), u = URL.createObjectURL(new Blob([await r.text()], { type: "text/vcard" })), d = document.createElement("a");
      d.href = u; d.download = S().site.slug + ".vcf"; d.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); toast("Saved. Open it to add the contact.");
    });
    f.srcdoc = h;
  }
  const act = {
    ksee: see, kedit: () => go("card/edit"),
    async ksend() { const text = `Here's my card. Tap "Save to your phone" and you've got me: ${link()}`; if (S().demo) return toast("Practice copy. The real one sends your card link."); try { if (navigator.share) return await navigator.share({ text }); await navigator.clipboard.writeText(text); toast("Copied. Paste it into a message."); } catch {} },
    async koff(b) { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "Tap again. The link stops working."; return; } const r = await api("content", { key: "card", value: { ...S().content.card, on: false } }); S().content.card = r.value; go(""); toast("Your card is switched off"); }
  };
  return { view, strip, act };
}
