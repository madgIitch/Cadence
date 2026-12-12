// Service worker mínimo: hace la PWA instalable. La caché offline llega con CAD-004.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
