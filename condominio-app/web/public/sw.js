// Service worker: solo muestra avisos de emergencia y abre la app al tocarlos.
self.addEventListener("push", (e) => {
  let d = { titulo: "Aviso del condominio", cuerpo: "", url: "/" };
  try { d = { ...d, ...e.data.json() }; } catch {}
  e.waitUntil(self.registration.showNotification(d.titulo, {
    body: d.cuerpo, data: { url: d.url }, tag: "alerta", renotify: true, requireInteraction: true,
    vibrate: [400, 150, 400, 150, 400],
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: "window" }).then((ws) => {
    const w = ws.find((x) => "focus" in x);
    return w ? w.focus() : clients.openWindow(e.notification.data?.url || "/");
  }));
});
