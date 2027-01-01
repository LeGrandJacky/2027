const CACHE = "mes-resolutions-v2";
const SHELL = [
  "./",
  "./index.html",
  "./store.js",
  "./manifest.webmanifest",
  "./fonts/fonts.css",
  "./fonts/Exo2-400-latin.woff2",
  "./fonts/Exo2-400-latinext.woff2",
  "./fonts/Exo2-600-latin.woff2",
  "./fonts/Exo2-600-latinext.woff2",
  "./fonts/Oxanium-500-latin.woff2",
  "./fonts/Oxanium-500-latinext.woff2",
  "./fonts/Oxanium-700-latin.woff2",
  "./fonts/Oxanium-700-latinext.woff2",
  "./icons/apple-touch-icon.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-512-maskable.png",
  "./icons/favicon-32.png",
].map((path) => new URL(path, self.location).href);

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const scope = new URL("./", self.location).href;
  if (!url.href.startsWith(scope) && url.href !== scope.slice(0, -1)) return;
  event.respondWith(
    caches.match(req).then((hit) => {
      const fresh = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => hit || caches.match(new URL("./index.html", self.location).href));
      return hit || fresh;
    }),
  );
});
