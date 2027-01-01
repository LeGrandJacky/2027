const CACHE = "mes-resolutions-v4";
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
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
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
  const shell = req.mode === "navigate" || /\.(html|js|webmanifest)$/.test(url.pathname);
  event.respondWith(shell ? latest(req) : cached(req));
});

// Polices et icônes : elles ne changent pas, la copie suffit.
async function cached(req) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) (await caches.open(CACHE)).put(req, res.clone());
  return res;
}

// La page et son code : la version en ligne si elle arrive vite, sinon la copie. Une mise à jour se voit dès l'ouverture.
async function latest(req) {
  const key = req.mode === "navigate" ? new URL("./index.html", self.location).href : req;
  const hit = await caches.match(key);
  const net = fetch(req.mode === "navigate" ? key : req, { cache: "no-cache" }).then(async (res) => {
    if (res.ok) (await caches.open(CACHE)).put(key, res.clone());
    return res.ok || !hit ? res : hit;
  });
  if (!hit) return net;
  return Promise.race([net.catch(() => hit), new Promise((ok) => setTimeout(ok, 2500, hit))]);
}
