/* Phone alerts. The alert arrives empty; the words are fetched here, behind the owner's login. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("push", e => e.waitUntil((async () => {
  let a = { title: "Your website", body: "Something new is waiting", go: "" };
  try { const r = await fetch("/api/alert", { credentials: "same-origin" }); if (r.ok) a = await r.json(); } catch {}
  await self.registration.showNotification(a.title, { body: a.body, tag: "sd", renotify: true, icon: "img/icon-192.png", data: { go: a.go } });
})()));
self.addEventListener("notificationclick", e => { e.notification.close(); e.waitUntil((async () => {
  const to = "/#" + (e.notification.data?.go || ""), w = (await self.clients.matchAll({ type: "window" }))[0];
  if (w) { await w.focus(); w.navigate(to).catch(() => {}); } else await self.clients.openWindow(to);
})()); });
