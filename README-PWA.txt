MAJOR CHESS — PWA UPDATE
========================

WHAT WAS ADDED
- manifest.json: app name, colors, standalone display and install icons.
- sw.js: service worker for app-shell caching and offline page fallback.
- icons/icon-192.png and icons/icon-512.png: install icons.
- PWA metadata and service-worker registration in all four HTML pages.

DEPLOY
1. Extract this ZIP.
2. Upload the CONTENTS of the Major-Chess1-main folder to the ROOT of your GitHub Pages repository.
   Do not upload the outer Major-Chess1-main folder as a nested folder.
3. Commit/push and wait for GitHub Pages to finish deploying.
4. Open the HTTPS GitHub Pages URL in Chrome on Android.
5. Open Chrome menu (three dots) and choose "Install app" or "Add to Home screen".

NOTES
- Keep the existing Firebase configuration and database rules unchanged.
- Firebase/Google/external requests are not intercepted by the service worker.
  Online Duel, account login and realtime features still require an internet connection.
- The app shell, pages, styles, scripts, avatars and chess-piece images are cached.
  Large audio/video files are streamed normally and are not included in the initial cache.
- Service workers require HTTPS (GitHub Pages provides HTTPS) or localhost.
- PWA installation does not make a public GitHub repository private. Browser-delivered
  HTML/CSS/JavaScript can still be inspected by visitors.
