self.addEventListener("push", (event) => {
  let message = {};
  try { message = event.data ? event.data.json() : {}; } catch { message = { body: event.data?.text() || "" }; }
  event.waitUntil(self.registration.showNotification(message.title || "متجرك", {
    body: message.body || "لديك إشعار جديد.",
    icon: "/icons/icon-192x192.png",
    badge: "/icons/icon-192x192.png",
    image: typeof message.image === "string" && (message.image.startsWith("/") && !message.image.startsWith("//") || message.image.startsWith("https://")) ? message.image : undefined,
    data: { url: typeof message.url === "string" && message.url.startsWith("/") && !message.url.startsWith("//") ? message.url : "/account/notifications" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const requested = event.notification.data?.url;
  const url = typeof requested === "string" && requested.startsWith("/") && !requested.startsWith("//") ? requested : "/account/notifications";
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
    const existing = clients.find((client) => new URL(client.url).origin === self.location.origin);
    if (existing) return existing.navigate(url).then(() => existing.focus());
    return self.clients.openWindow(url);
  }));
});
