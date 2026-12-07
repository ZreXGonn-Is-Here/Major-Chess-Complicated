const CACHE_NAME = "major-chess-pwa-v2";
const APP_SHELL = [
  "./", "./index.html", "./online.html", "./offline.html", "./account.html", "./ranked.html",
  "./offline.css", "./online.css", "./lobby.css", "./account.css",
  "./offline.js", "./online.js", "./lobby.js", "./account.js", "./profile.js", "./ranked.js", "./ranked-config.js",
  "./audio.js", "./firebase-config.js", "./manifest.json",
  "./icons/icon-192.png", "./icons/icon-512.png", "./assets/chess-hero.jpg",
  "./assets/avatars/avatar-01.png",
  "./assets/avatars/avatar-02.png",
  "./assets/avatars/avatar-03.png",
  "./assets/avatars/avatar-04.png",
  "./assets/avatars/avatar-05.png",
  "./assets/avatars/avatar-06.png",
  "./assets/avatars/avatar-07.png",
  "./assets/avatars/avatar-08.png",
  "./assets/avatars/avatar-09.png",
  "./assets/avatars/avatar-10.png",
  "./assets/avatars/avatar-11.png",
  "./assets/avatars/avatar-12.png",
  "./assets/avatars/avatar-13.png",
  "./assets/avatars/avatar-14.png",
  "./assets/avatars/avatar-15.png",
  "./assets/pieces/bB.png",
  "./assets/pieces/bK.png",
  "./assets/pieces/bN.png",
  "./assets/pieces/bP.png",
  "./assets/pieces/bQ.png",
  "./assets/pieces/bR.png",
  "./assets/pieces/wB.png",
  "./assets/pieces/wK.png",
  "./assets/pieces/wN.png",
  "./assets/pieces/wP.png",
  "./assets/pieces/wQ.png",
  "./assets/pieces/wR.png"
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
      .then(keys => Promise.all(keys.filter(key => key.startsWith("major-chess-") && key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);

  // Never intercept Firebase, Google services, or other external requests.
  // This keeps authentication, database sync, and realtime features online.
  if (url.origin !== self.location.origin || request.method !== "GET") return;
  // Stream large audio/video files directly; do not pre-cache multi-megabyte media.
  if (/\/assets\/(audio|video)\//.test(url.pathname)) return;

  // Pages: try network first so updates appear, then use the saved app shell.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).then(response => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      }).catch(async () => {
        const cached = await caches.match(request);
        return cached || caches.match("./index.html");
      })
    );
    return;
  }

  // App files and images: cache first, then fetch and save.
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
