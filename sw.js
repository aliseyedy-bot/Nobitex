const CACHE_NAME = "nbx-v13-5";
let BG_CFG = null;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", e => {
  e.waitUntil(
    self.clients.claim().then(() =>
      caches.keys().then(keys =>
        Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
      )
    )
  );
});

self.addEventListener("message", e => {
  const d = e.data;
  if (!d) return;
  if (d.type === "bg-config") {
    BG_CFG = d;
    runBgCheck().catch(() => {});
  }
});

async function runBgCheck() {
  if (!BG_CFG) return;
  const { botUrl, botKey, au, owned } = BG_CFG;
  if (!botUrl || !botKey || !au || au.m === "off") return;

  const r = await fetch(botUrl.replace(/\/$/, "") + "/state", {
    headers: { "X-Key": botKey },
    cache: "no-store"
  });
  if (!r.ok) return;

  const st = await r.json();
  const clients = await self.clients.matchAll({ includeUncontrolled: true });
  clients.forEach(c => c.postMessage({ type: "bg-state-synced", state: st }));

  const log = Array.isArray(st.log) ? st.log : [];
  const latest = log[0];
  if (latest && latest.side === "sell" && Array.isArray(owned) && !owned.includes(latest.base)) return;

  if (latest && Date.now() - (+latest.t || 0) < 120000) {
    await self.registration.showNotification("مشاور نوبیتکس", {
      body: `${latest.side === "buy" ? "خرید" : "فروش"} ${latest.base} @ ${latest.price}`,
      tag: "bg:" + latest.t,
      data: { side: latest.side, base: latest.base }
    });
  }
}

self.addEventListener("periodicsync", e => {
  if (e.tag === "nbx-autotrade") e.waitUntil(runBgCheck().catch(() => {}));
});

self.addEventListener("sync", e => {
  if (e.tag === "nbx-autotrade") e.waitUntil(runBgCheck().catch(() => {}));
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const data = e.notification.data || null;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
      if (list.length) {
        const win = list[0];
        win.postMessage({ type: "notify-click", data });
        return win.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow("./?v=13.5");
    })
  );
});
