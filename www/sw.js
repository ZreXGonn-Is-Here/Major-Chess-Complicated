const CACHE_NAME = "major-chess-pwa-v7";

const APP_SHELL = [
  "./",
  "./index.html",
  "./online.html",
  "./offline.html",
  "./account.html",
  "./offline.css",
  "./online.css",
  "./lobby.css",
  "./account.css",
  "./offline.js",
  "./online.js",
  "./lobby.js",
  "./account.js",
  "./audio.js",
  "./firebase-config.js",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./assets/chess-hero.jpg",
  ...Array.from({length: 15}, (_, i) =>
    `./assets/avatars/avatar-${String(i + 1).padStart(2, "0")}.png`
  ),
  ...["bB","bK","bN","bP","bQ","bR","wB","wK","wN","wP","wQ","wR"]
    .map(piece => `./assets/pieces/${piece}.png`)
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache =>
        Promise.all(
          APP_SHELL.map(file =>
            cache.add(file).catch(error => {
              console.warn("Precache dilewati:", file, error);
            })
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys =>
        Promise.all(
          keys
            .filter(key =>
              key.startsWith("major-chess-") &&
              key !== CACHE_NAME
            )
            .map(key => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);

  if (
    url.origin !== self.location.origin ||
    request.method !== "GET"
  ) return;

  if (/\/assets\/(audio|video)\//.test(url.pathname)) return;

  const networkFirst =
    request.mode === "navigate" ||
    /\.(js|css|html|json)$/.test(url.pathname);

  if (networkFirst) {
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME)
              .then(cache => cache.put(request, copy))
              .catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);

          if (cached) return cached;

          if (request.mode === "navigate") {
            return await caches.match("./index.html") ||
              Response.error();
          }

          return Response.error();
        })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(cached => {
      if (cached) return cached;

      return fetch(request).then(response => {
        if (
          response &&
          response.ok &&
          response.type === "basic"
        ) {
          const copy = response.clone();
          caches.open(CACHE_NAME)
            .then(cache => cache.put(request, copy))
            .catch(() => {});
        }

        return response;
      });
    })
  );
});
