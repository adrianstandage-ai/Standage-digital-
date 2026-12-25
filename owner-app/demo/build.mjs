// node demo/build.mjs <output folder> <folder holding sql.js's dist files>
// Makes the practice copy: the app, plus a copy of the Larkin & Lather demo website joined to it. Plain files, no server.
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, readdirSync } from "node:fs"; import { join, dirname } from "node:path"; import { fileURLToPath } from "node:url";
const me = join(dirname(fileURLToPath(import.meta.url)), ".."), [out, sql] = process.argv.slice(2);
if (!out || !sql) throw Error("Give an output folder and the sql.js dist folder");
rmSync(out, { recursive: true, force: true }); mkdirSync(join(out, "demo"), { recursive: true });
cpSync(join(me, "public"), out, { recursive: true }); cpSync(join(me, "src"), join(out, "src"), { recursive: true });
for (const f of ["_headers", "sw.js", "manifest.webmanifest"]) rmSync(join(out, f));
for (const f of ["d1.js", "seed.js"]) copyFileSync(join(me, "demo", f), join(out, "demo", f));
copyFileSync(join(me, "demo/boot.js"), join(out, "boot.js")); writeFileSync(join(out, "demo/schema.sql"), readdirSync(join(me, "migrations")).sort().map(f => readFileSync(join(me, "migrations", f), "utf8")).join("\n")); rmSync(join(out, "src/index.js"));
mkdirSync(join(out, "public"), { recursive: true }); copyFileSync(join(me, "public/forecast.js"), join(out, "public/forecast.js"));
for (const f of ["sql-wasm.js", "sql-wasm.wasm"]) copyFileSync(join(sql, f), join(out, "demo", f));
const swap = (s, list) => { for (const [a, b] of list) { if (s.split(a).length !== 2) throw Error("Expected once: " + a.slice(0, 80)); s = s.replace(a, () => b); } return s; };

let app = readFileSync(join(out, "index.html"), "utf8");
app = swap(app, [["<link rel=\"manifest\" href=\"manifest.webmanifest\">\n", ""], ["<!--demo-->", `<script src="boot.js" type="module"></script>`], [`<div id="app"`, `<style>.demo-bar{background:#fff;color:#0b2a33;display:flex;justify-content:space-between;align-items:center;gap:12px;padding:6px 22px;min-height:58px;font-size:16px;line-height:1.25}.demo-bar a{font-weight:700;min-height:44px;display:flex;align-items:center;white-space:nowrap;text-underline-offset:4px}.hero{height:calc(100svh - var(--tabs) - 176px)}</style><div class="demo-bar"><span>Practice copy, made-up people</span><a href="site/">Be a customer</a></div>\n<div id="app"`],
  [`<div id="toast" role="status"></div>`, `<div id="toast" role="status"></div>\n<div class="demo-bar" style="background:#0b2a33;color:#fff"><span>Nothing here is sent to anyone.</span><button data-reset style="font-weight:700;text-decoration:underline;min-height:48px">Start again</button></div>`]]);
writeFileSync(join(out, "index.html"), app);

cpSync(join(me, "../showcase/larkin-lather"), join(out, "site"), { recursive: true });
let s = readFileSync(join(out, "site/index.html"), "utf8");
s = swap(s, [
  [`<button id="notes" aria-pressed="false">Run a cleaning team?</button>`, `<a href="../" style="display:flex;align-items:center;min-height:44px;padding:0 14px;border-radius:10px;background:var(--glove);color:var(--ink);font-weight:700;text-decoration:none;white-space:nowrap">Owner's app</a>`],
  [`<header class="hero">`, `<div class="nbar" data-sd="notice" data-sd-area="notice" hidden></div>\n<header class="hero">`],
  [`<section class="price" id="price">`, `<section class="price" id="price" data-sd-area="prices">`],
  [`/* before and after */`, `.nbar{background:var(--ink);color:#fff;border-top:2px solid #ffffff2b;padding:15px 22px;font-weight:700;font-size:20px;line-height:1.3;text-align:center;text-wrap:balance}
.jobs{padding:74px 0 0}.jobs h2{padding-bottom:28px}[data-sd=photos]{display:flex;gap:4px;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none}
.sd-photo{flex:none;width:78vw;max-width:460px;margin:0;scroll-snap-align:center;background:var(--sky)}.sd-photo img,.sd-photo video{height:96vw;max-height:560px;object-fit:cover}.sd-photo figcaption{padding:14px 22px 16px;font-weight:600;min-height:58px}
.hrs{padding:78px 0 74px}.hrs h2+p{margin:14px 0 22px;font-weight:700;font-size:23px}.sd-row{display:flex;justify-content:space-between;gap:16px;padding:11px 0;border-bottom:2px solid #0b2a3322;font-size:21px}.sd-today{background:var(--glove);margin:0 -22px;padding-inline:22px;border-color:transparent}.sd-special{color:#a3261c}
.ask{background:var(--sky);padding:74px 0}.ask form{display:grid;gap:18px;margin-top:26px;max-width:560px}.ask label{font-weight:600}.ask input:not([type=hidden]),.ask textarea{display:block;width:100%;margin-top:6px;border:2px solid var(--ink);border-radius:12px;background:#fff;padding:13px 15px;min-height:56px;font-weight:400}.sd-say{font-weight:700;font-size:21px}.trap{position:absolute;left:-9999px}
.sd-review{margin:0;padding:26px 0;border-top:2px solid var(--ink)}.sd-stars{color:#b98900;font-size:28px;letter-spacing:2px}.sd-review blockquote{margin:8px 0;font-size:clamp(28px,7.600vw,44px);font-weight:700;font-stretch:88%;line-height:1.08;letter-spacing:-.025em;overflow-wrap:anywhere}
/* before and after */`],
  [`<section class="end">`, `<section class="jobs" data-sd-area="photos"><div class="in"><h2>Lately.</h2></div><div data-sd="photos"></div></section>
<section class="hrs" data-sd-area="hours"><div class="in"><h2>When we work.</h2><p data-sd="open"></p><div data-sd="hours"></div></div></section>
<section class="ask" id="ask"><div class="in"><h2>Ask us to come.</h2><p id="askq" style="margin-top:14px"></p><form data-sd="enquiry" data-thanks="Thank you. It's in the owner's app now." novalidate><label>Your name<input name="name" autocomplete="off" maxlength="60"></label><label>Your phone number<input name="phone" type="tel" autocomplete="off" maxlength="30"></label><label>What do you need?<textarea name="message" rows="3" maxlength="600"></textarea></label><input type="hidden" name="service" id="fs"><input type="hidden" name="quoted" id="fq"><div class="trap" aria-hidden="true"><input name="website" tabindex="-1" autocomplete="off"></div><button class="btn">Send it</button><p data-sd-say class="sd-say"></p></form><p class="eg">Practice site. This only goes to the practice app on your phone. Made-up details are best.</p></div></section>
<section class="end">`],
  [`<section class="rev" id="rev">`, `<section class="rev" id="rev" data-sd-area="reviews">`],
  [`<p class="lead">There are no reviews here yet, because this is a demo and we won't make them up. Write one and watch what happens.</p>`, `<p class="lead">Write one, then open the owner's app. It stays off this page until the owner puts it live.</p><div data-sd="reviews" hidden style="margin-top:26px"></div>`],
  [`<form id="rf" novalidate>`, `<form data-sd="review" novalidate><input type="hidden" name="stars" id="sv" value="5">`], [`<input id="rn" `, `<input name="name" id="rn" `], [`<textarea id="rt" `, `<textarea name="text" id="rt" `], [`<p id="re" role="alert" style="margin-top:12px;font-weight:600"></p>`, `<p data-sd-say class="sd-say" style="margin-top:12px"></p>`],
  [`<div class="ph" id="phone"><div class="scr"><time>14:05</time><em>The owner's phone</em><div id="nt" aria-live="polite"></div></div></div>\n<div id="pub" hidden></div>`, ``],
  [`<a href="/start/" style="font-weight:700">`, `<a href="https://standagedigital.co.uk/start/" style="font-weight:700">`], [`<a href="/start/" style="display`, `<a href="https://standagedigital.co.uk/start/" style="display`],
  ["`<button data-k=\"${i}\">${k[0]}<small>${k[1]}</small></button>`", "`<button data-k=\"${i}\">${k[0]}<small>${k[1]}, £${k[2]} an hour</small></button>`"],
  [`const K=[[`, `let K=[[`], [`$('#barp').textContent=\`£\${t} a visit\`;`, `$('#barp').textContent=\`£\${t} a visit\`;$('#fs').value=k[0];$('#fq').value=t;$('#askq').textContent=\`You're asking about \${k[4]} at £\${t}.\`;`],
  [`$$('[data-wa]').forEach(b=>b.onclick=()=>toast('Demo only. On a real site this opens WhatsApp with the message ready to send to the team.'));`, `$$('[data-wa]').forEach(b=>{b.textContent='Ask us to come';b.onclick=()=>$('#ask').scrollIntoView({behavior:calm?'auto':'smooth'})});
document.addEventListener('sd:content',e=>{const p=e.detail.prices;if(!p||!p.length)return;const M={regular:[1,'a regular clean'],deep:[1.7,'a one-off deep clean'],changeover:[1.1,'a holiday-let changeover']},m=p.filter(i=>i.group!=='extras');K=m.map(i=>[i.name,i.note||i.unit,i.amount,...(M[i.id]||[1,i.name.toLowerCase()])]);X.splice(0,X.length,...p.filter(i=>i.group==='extras').map(i=>[i.name,i.amount]));kind=Math.min(kind,K.length-1);[...ex].forEach(i=>i>=X.length&&ex.delete(i));
$('#kind').innerHTML='';K.forEach((k,i)=>{const b=document.createElement('button');b.dataset.k=i;b.dataset.sdItem=m[i].id;b.textContent=k[0];const s=document.createElement('small');s.textContent=(k[1]?k[1]+', ':'')+SD.money(k[2])+' an hour';b.append(s);$('#kind').append(b)});$('#ex').replaceChildren(...X.map((x,i)=>{const b=document.createElement('button');b.dataset.x=i;b.dataset.sdItem=p.filter(q=>q.group==='extras')[i].id;b.textContent=x[0]+' +'+SD.money(x[1]);return b}));price()});`]
]);
// the pretend phone and its notes are replaced by the real thing
const a = s.indexOf("$('#rf').onsubmit"), b = s.indexOf("</script>\n</body>"); if (a < 0 || b < a) throw Error("review script not found");
s = s.slice(0, a) + "$('#stars').addEventListener('click',()=>$('#sv').value=st);\n" + s.slice(b);
s = s.replace("</script>\n</body>", `</script>\n<script src="../boot.js" type="module"></script>\n<script src="../site.js" data-site="larkin-lather" defer></script>\n</body>`).replaceAll("7.600vw", "7.6vw");
writeFileSync(join(out, "site/index.html"), s);
console.log("Practice copy written to", out);
