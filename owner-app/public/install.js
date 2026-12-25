/* "Put this on your home screen": asks after login, and keeps a button on the main page until it's done.
   Chrome, Edge and Samsung's browser sometimes hand us a one-tap install. iPhones never do, so the steps by hand are always there. */
let offer = null;                                                // the browser's own install question, once it gives us one
const keep = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
const inside = () => matchMedia("(display-mode:standalone)").matches || navigator.standalone === true, DAY = 864e5, TIMES = 3, GAP = 14 * DAY;
let changed = () => {};
addEventListener("beforeinstallprompt", e => { e.preventDefault(); offer = e; keep.set("sd-installed", null); changed(); });      // it only asks when the app isn't there, so this also notices someone who removed it
addEventListener("appinstalled", () => { offer = null; keep.set("sd-installed", "1"); changed(); });
if (inside()) keep.set("sd-installed", "1");

export function steps(ua = navigator.userAgent, touch = navigator.maxTouchPoints) {
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1)) return /GSA|FBAN|FBAV|Instagram/.test(ua) ? ["Open this page in Safari first", "Tap Share, the square with an arrow. If you can't see it, tap the three dots", "Scroll down and tap “Add to Home Screen”", "Tap Add"] : ["Tap Share, the square with an arrow. If you can't see it, tap the three dots", "Scroll down and tap “Add to Home Screen”", "Tap Add"];
  if (/SamsungBrowser/.test(ua)) return ["Tap the three lines at the bottom", "Tap “Add page to”, or the plus sign", "Tap “Home screen”, then Add"];
  if (/Android/.test(ua)) return ["Tap the three dots at the top right", "Tap “Add to Home screen”", "Tap Install, or Add"];
  if (/Macintosh/.test(ua) && !/Chrome|Firefox/.test(ua)) return ["Open the File menu at the top of the screen", "Click “Add to Dock”", "Click Add"];
  if (/Firefox/.test(ua)) return ["Open this page in Chrome or Edge first", "Click the small install picture at the end of the address bar", "Click Install"];
  return ["Click the small install picture at the end of the address bar, or open the three dots", "Click Install"];
}
export function makeInstall({ sheet, closeSheet, toast, ic, redraw, demo }) {
  const phone = () => /Android|iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1), place = () => phone() ? "home screen" : "computer";
  const done = () => !demo() && (inside() || keep.get("sd-installed") === "1");
  const view = asked => {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    sheet(`<div id="inst"><img src="img/icon-192.png" alt="" width="104" height="104"><h2>${asked ? `Want this on your ${place()}?` : `Put it on your ${place()}`}</h2><p>One tap and you're in, like any other app. No link to remember.</p>
    ${demo() ? `<p class="soft">This is the practice copy, so there's nothing to add. Your real app shows the steps here.</p>` : offer ? `<button class="btn" style="width:100%" data-a="inst">Add it now</button>` : `<ol>${steps().map(s => `<li>${s}</li>`).join("")}</ol>${ios ? `<p class="soft">The first time you open it from there, you may need to log in once more.</p>` : ""}<button class="btn" style="width:100%" data-a="instdone">I've added it</button>`}
    ${asked ? `<button class="btn o" style="width:100%;margin-top:10px" data-a="close">Not now</button><p class="soft">You can do it later from the button on your main page.</p>` : ""}</div>`);
    document.querySelector("#inst").dataset.asked = asked ? "1" : "";
  };
  changed = () => { const o = document.querySelector("#inst"); if (o && !o.dataset.found) { if (done()) closeSheet(); else view(o.dataset.asked); } if (!document.querySelector(".sheet") && !!document.querySelector(".put") === done()) redraw(); };
  /* Android often puts a new app in the list of all apps and not on the home screen. A website can't change that, so show how. */
  const find = () => sheet(`<div id="inst" data-found="1"><img src="img/icon-192.png" alt="" width="104" height="104"><h2>${/Android/.test(navigator.userAgent) ? "Now get it onto your home screen" : "Find this app"}</h2>
    ${/Android/.test(navigator.userAgent) ? `<p>If the icon isn't there already, your phone has put it with all your other apps.</p><ol><li>Go to your home screen and swipe up to see all your apps</li><li>Look for this picture, called “My website”</li><li>Press and hold it, then tap “Add to Home”, or drag it to where you want it</li></ol>` : phone() ? `<p>Swipe down in the middle of your home screen and type “My website”. Press and hold the icon to drag it where you want it.</p>` : `<p>Search your computer's apps for “My website”. You can pin it from there.</p>`}
    <button class="btn" style="width:100%" data-a="close">Got it</button><button class="btn o" style="width:100%;margin-top:10px" data-a="instlost">It isn't there</button></div>`);
  return {
    done, find: () => `<div class="grp"><h2>The app on your ${place()}</h2></div><button class="btn o" style="width:100%;margin-top:16px" data-a="instfind">Can't find the icon?</button>`, act: {
      instfind: find, instlost() { keep.set("sd-installed", null); view(false); },
      install: () => view(false),
      async inst() { const o = offer; if (!o) return view(false); offer = null; o.prompt(); const { outcome } = await o.userChoice; if (outcome === "accepted") { keep.set("sd-installed", "1"); closeSheet(); redraw(); if (/Android/.test(navigator.userAgent)) find(); else toast(`Done. Look for it on your ${place()}.`); } else view(false); },
      instdone() { keep.set("sd-installed", "1"); closeSheet(); redraw(); toast(`Lovely. Open it from your ${place()} next time.`); }
    },
    button: () => done() ? "" : `<div class="in"><button class="look put" data-a="install">${ic("plus")}Put this on your ${place()}</button></div>`,
    /* after login, on the main page only: three times at most, two weeks apart */
    ask(ok) {
      if (demo() || done()) return; const n = +keep.get("sd-asked-n") || 0, last = +keep.get("sd-asked") || 0; if (n >= TIMES || Date.now() - last < GAP) return;
      setTimeout(() => { if (!ok() || done() || document.querySelector(".sheet")) return; keep.set("sd-asked-n", n + 1); keep.set("sd-asked", Date.now()); view(true); }, 1500);
    }
  };
}
