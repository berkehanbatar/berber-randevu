// Panel anlık bildirimleri için service worker. Önbellek/çevrimdışı yok: yalnız bildirimi gösterir
// ve tıklanınca paneli açar. Bildirim içeriğinde müşteri adı/telefonu yoktur.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let v = {};
  try {
    v = e.data ? e.data.json() : {};
  } catch {
    v = {};
  }
  e.waitUntil(
    self.registration.showNotification(v.title || "Randevu", {
      body: v.body || "",
      icon: "/apple-icon.png",
      badge: "/apple-icon.png",
      tag: v.tag || undefined,
      renotify: Boolean(v.tag),
      data: { url: typeof v.url === "string" && v.url.startsWith("/") ? v.url : "/panel" },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "/panel", self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((l) => {
      const acik = l.find((c) => new URL(c.url).pathname.startsWith("/panel"));
      if (acik) return acik.navigate(url).then((c) => (c || acik).focus());
      return self.clients.openWindow(url);
    }),
  );
});
