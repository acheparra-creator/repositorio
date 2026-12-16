// Service worker: muestra los avisos del condominio y abre la app al tocarlos.
// tipo "alerta" (pánico): insistente, vibra y no se quita sola. tipo "aviso": normal.
self.addEventListener("push", (e) => {
  let d = { titulo: "Aviso del condominio", cuerpo: "", url: "/", tipo: "alerta" };
  try { d = { ...d, ...e.data.json() }; } catch {}
  const alerta = d.tipo !== "aviso";
  e.waitUntil(self.registration.showNotification(d.titulo, alerta
    ? { body: d.cuerpo, data: { url: d.url }, tag: "alerta", renotify: true, requireInteraction: true, vibrate: [400, 150, 400, 150, 400] }
    : { body: d.cuerpo, data: { url: d.url }, tag: d.url }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = e.notification.data?.url || "/";
  e.waitUntil(clients.matchAll({ type: "window" }).then(async (ws) => {
    const w = ws.find((x) => "focus" in x);
    if (!w) return clients.openWindow(url);
    if ("navigate" in w) await w.navigate(url).catch(() => {});
    return w.focus();
  }));
});
