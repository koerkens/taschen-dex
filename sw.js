/* Taschen-Dex Service Worker: liefert alles aus dem lokalen Speicher.
   Neue Versionen lädt nur die App selbst, wenn du auf "Nach Updates suchen" tippst. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.searchParams.has("dl")) return; // Downloads für Installation/Update gehen ans Netz
  e.respondWith((async () => {
    try {
      const meta = await caches.open("tdex-meta"), cur = await meta.match("current");
      if (cur) {
        const c = await caches.open(await cur.text());
        url.search = ""; url.hash = "";
        let r = await c.match(url.href);
        if (!r && req.mode === "navigate") r = await c.match(new URL("index.html", self.registration.scope).href);
        if (r) return r;
      }
    } catch {}
    return fetch(req);
  })());
});
