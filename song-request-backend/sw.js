self.addEventListener("push", event => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : "" };
  }

  const title = String(payload.title || "Dave Graham Live — New song request");
  const body = String(payload.body || "A new song request has arrived.");
  const requestId = String(payload.requestId || "");
  const targetUrl = String(payload.url || "https://davegrahamlive.com/song-request-backend/admin.html");

  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: "/LOGO3.png",
    badge: "/LOGO3.png",
    silent: true,
    tag: requestId ? "song-request-" + requestId : undefined,
    renotify: false,
    data: { url: targetUrl }
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const targetUrl = event.notification.data?.url ||
    "https://davegrahamlive.com/song-request-backend/admin.html";

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith("https://davegrahamlive.com/song-request-backend/")) {
        await client.focus();
        if ("navigate" in client && client.url !== targetUrl) await client.navigate(targetUrl);
        return;
      }
    }
    await self.clients.openWindow(targetUrl);
  })());
});
