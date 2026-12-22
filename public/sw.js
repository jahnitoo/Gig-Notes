// Hors ligne : réseau d'abord (donc toujours la dernière version quand il y a du réseau),
// copie locale si le réseau est absent ou trop lent (salle de concert).
// L'origine jahnitoo.github.io est partagée avec les applis sœurs : ne toucher qu'au cache « gignotes- ».
const CACHE = "gignotes-v1";
const FILES = ["./", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png"];
const TIMEOUT_MS = 2500;

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "no-cache" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith("gignotes-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || !url.href.startsWith(self.registration.scope)) return;
  // Une seule page : toute navigation (?test, #edit…) est servie par la même copie.
  const key = e.request.mode === "navigate" ? "./" : e.request;

  const network = fetch(e.request.url, { cache: "no-cache" }).then(async (res) => {
    // Ni erreur 404, ni page de connexion d'un wifi public dans le cache.
    if (res.ok && !res.redirected && res.type === "basic") await (await caches.open(CACHE)).put(key, res.clone());
    return res;
  });
  e.waitUntil(network.catch(() => {}));

  e.respondWith(
    (async () => {
      const cached = await (await caches.open(CACHE)).match(key);
      if (!cached) return network;
      const timeout = new Promise((r) => setTimeout(() => r(cached), TIMEOUT_MS));
      const fresh = network.then((r) => (r.ok && !r.redirected ? r : cached)).catch(() => cached);
      return Promise.race([fresh, timeout]);
    })(),
  );
});
