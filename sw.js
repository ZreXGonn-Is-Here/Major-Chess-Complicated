cd ~/Major-Chess-Complicated

cat > sw.js <<'EOF'
const CACHE_NAME = "major-chess-pwa-v3";

const APP_SHELL = [
  "./", "./index.html", "./online.html", "./offline.html",
  "./account.html", "./ranked.html",
  "./offline.css", "./online.css", "./lobby.css",
  "./account.css", "./ranked.css",
  "./offline.js", "./online.js", "./lobby.js",
  "./account.js", "./profile.js", "./ranked.js",
  "./ranked-config.js", "./audio.js",
  "./firebase-config.js", "./manifest.json",
  "./icons/icon-192.png", "./icons/icon-512.png",
  "./assets/chess-hero.jpg"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => key.startsWith("major-chess-") && key !== CACHE_NAME)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);

  if (url.origin !== self.location.origin || request.method !== "GET") return;
  if (/\/assets\/(audio|video)\//.test(url.pathname)) return;

  // File aplikasi: jaringan dulu agar perubahan terbaru terbaca.
  if (
    request.mode === "navigate" ||
    /\.(js|css|html|json)$/.test(url.pathname)
  ) {
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;

          if (request.mode === "navigate") {
            return caches.match("./index.html");
          }

          return Response.error();
        })
    );
    return;
  }

  // Gambar dan aset statis: cache-first.
  event.respondWith(
    caches.match(request).then(cached => {
      if (cached) return cached;

      return fetch(request).then(response => {
        if (response && response.ok && response.type === "basic") {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
EOF

cp sw.js www/sw.js

git add sw.js www/sw.js
git commit -m "Fix stale service worker cache"
git push origin main
