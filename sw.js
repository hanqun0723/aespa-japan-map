const CACHE_NAME = "aespa-map-v11";
const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./styles.css?v=11",
  "./storyline.js?v=11",
  "./app.js?v=11",
  "./data/storyline.json",
  "./manifest.webmanifest",
  "./assets/icon.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS.map((u) => new Request(u, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const isSameOrigin = event.request.url.startsWith(self.location.origin);
  const fetchReq = isSameOrigin ? new Request(event.request, { cache: "no-cache" }) : event.request;

  event.respondWith(
    fetch(fetchReq)
      .then((res) => {
        if (res && res.status === 200 && isSameOrigin) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
