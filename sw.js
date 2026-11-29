/* Taschen-Dex Service Worker (v2): liefert alles aus dem lokalen Speicher.
   Neue Versionen lädt die App, wenn du auf "Nach Updates suchen" tippst.
   Ausnahme: Wenn dieser Service Worker selbst erneuert wird, bringt er die App
   einmalig auf den neuesten Stand (nur geänderte Dateien). So kommen Reparaturen
   auch bei einer App an, die sich nicht mehr öffnen lässt. */
const SW_VERSION = 4;
// v4: keine COOP/COEP-Kopfzeilen mehr – der Amazon-Kinder-Browser startet die App damit nicht.
function isolated(resp){ return resp; }
function isolatedUnused(resp){
  if (!resp || resp.status === 0 || resp.type === "opaque") return resp;
  const h = new Headers(resp.headers);
  h.set("Cross-Origin-Embedder-Policy", "require-corp");
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  h.set("Cross-Origin-Resource-Policy", "same-origin");
  return new Response(resp.body, {status: resp.status, statusText: resp.statusText, headers: h});
}
const scopeUrl = p => new URL(p, self.registration.scope).href;

async function currentName(){
  const meta = await caches.open("tdex-meta"), r = await meta.match("current");
  return r ? r.text() : null;
}
async function selfRepair(){
  const oldName = await currentName();
  if (!oldName) return; // App wurde noch nie eingerichtet: nichts zu tun
  const res = await fetch(scopeUrl("files.json") + "?dl=" + Date.now(), {cache: "no-store"});
  if (!res.ok) return;
  const man = await res.json(), name = "tdex-" + man.version;
  if (name === oldName) return;
  const old = await caches.open(oldName), c = await caches.open(name);
  const oldManRes = await old.match(scopeUrl("files.json"));
  const oldHash = {};
  if (oldManRes) ((await oldManRes.json()).files || []).forEach(f => oldHash[f.path] = f.hash);
  for (const f of man.files) {
    const key = scopeUrl(f.path);
    if (await c.match(key)) continue;
    if (oldHash[f.path] === f.hash) { const r = await old.match(key); if (r) { await c.put(key, r); continue; } }
    const r = await fetch(key + "?dl=" + man.version, {cache: "no-store"});
    if (!r.ok) throw new Error(f.path);
    await c.put(key, new Response(await r.blob(), {headers: {"Content-Type": r.headers.get("Content-Type") || "application/octet-stream"}}));
  }
  await c.put(scopeUrl("./"), await c.match(scopeUrl("index.html")));
  await c.put(scopeUrl("files.json"), new Response(JSON.stringify(man), {headers: {"Content-Type": "application/json"}}));
  await (await caches.open("tdex-meta")).put("current", new Response(name));
  for (const k of await caches.keys()) if (k.startsWith("tdex-") && k !== name && k !== "tdex-meta") await caches.delete(k);
  for (const cl of await self.clients.matchAll({type: "window"})) cl.navigate(cl.url).catch(() => {});
}

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil((async () => {
  await self.clients.claim();
  try { await selfRepair(); } catch {}
})()));
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.searchParams.has("dl")) return; // Downloads für Installation/Update gehen ans Netz
  e.respondWith((async () => {
    try {
      const name = await currentName();
      if (name) {
        const c = await caches.open(name);
        url.search = ""; url.hash = "";
        let r = await c.match(url.href);
        if (!r && req.mode === "navigate") r = await c.match(scopeUrl("index.html"));
        if (r) return isolated(r);
      }
    } catch {}
    return isolated(await fetch(req));
  })());
});
