/* Fichas à Medida — service worker: a app abre sem rede com o que já foi visto.
   Página: rede primeiro (para ter sempre a versão nova), cache se não houver rede.
   Ficheiros e dados do próprio site: cache e atualização em fundo. Firebase e outros sites: não mexe. */
const CACHE = "fichas-v1";
const BASE = ["./", "index.html", "manifest.webmanifest", "dados/indice.json", "icones/icone-192.png", "icones/icone-512.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin) return;
  if (r.mode === "navigate") {
    e.respondWith(fetch(r).then((res) => { const c = res.clone(); caches.open(CACHE).then((k) => k.put("index.html", c)); return res; })
      .catch(() => caches.match("index.html")));
    return;
  }
  e.respondWith(caches.open(CACHE).then(async (k) => {
    const em = await k.match(r);
    const rede = fetch(r).then((res) => { if (res.ok) k.put(r, res.clone()); return res; }).catch(() => em);
    return em || rede;
  }));
});
