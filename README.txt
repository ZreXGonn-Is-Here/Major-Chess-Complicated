MAJOR CHESS — COMBINED EDITION

MAIN LOBBY
- index.html / lobby.css / lobby.js
- Background uses assets/chess-hero.jpg
- Select ONLINE DUEL or OFFLINE DUEL.

ONLINE DUEL
- online.html / online.css / online.js
- firebase-config.js and database.rules.json are included.
- online.js is copied byte-for-byte from the supplied online app.js.
- firebase-config.js is copied byte-for-byte from the supplied project.
- The existing online game logic and Firebase configuration are intentionally kept unchanged.

OFFLINE DUEL
- offline.html / offline.css / offline.js
- Separate local two-player game; it does not use Firebase.

ASSETS
- Keep assets/chess-hero.jpg and assets/pieces/ unchanged.
- Put the 15 avatar PNG files in assets/avatars/ as avatar-01.png through avatar-15.png.

PUBLISH
Upload all files and folders in this package to the root of the existing Major-Chess repository. Do not delete assets or firebase-config.js.

NOTE
The original online/offline chess modules still load chess.js from esm.sh and Google Fonts from Google Fonts, as in their source projects. The main lobby itself uses the existing local hero image.
