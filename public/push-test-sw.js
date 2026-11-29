self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: "発掘LAB 通知テスト", body: "テスト通知を受信しました。", url: "/admin/push-test" };
  }

  const title = typeof payload.title === "string" ? payload.title : "発掘LAB 通知テスト";
  const options = {
    body: typeof payload.body === "string" ? payload.body : "テスト通知を受信しました。",
    tag: typeof payload.tag === "string" ? payload.tag : "hakkutsu-push-test",
    data: { url: typeof payload.url === "string" ? payload.url : "/admin/push-test" },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = event.notification.data && typeof event.notification.data.url === "string"
    ? event.notification.data.url
    : "/admin/push-test";
  event.waitUntil(clients.openWindow(new URL(path, self.location.origin).href));
});
