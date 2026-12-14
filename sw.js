// sw.js — Service worker mínimo.
// Su única función es habilitar que Chrome/Android ofrezca "Instalar app".
// No cachea nada todavía: cada visita sigue pidiendo los datos reales
// a Firebase, así los RDO siempre están actualizados.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", () => self.clients.claim());
self.addEventListener("fetch", () => {}); // requerido para que cuente como PWA instalable
