
/* Major Chess Audio Controller
   Media files expected:
   assets/audio/lobby.mp3
   assets/audio/online-meme.mp3
   assets/audio/move.mp3
*/
(() => {
  // V2 membuat pengaturan audio lama tidak otomatis mengaktifkan musik.
  const STORAGE_KEY = "majorChessAudioSettingsV2";
  const mode = document.body?.dataset.audioMode || "lobby";

  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    } catch {
      return {};
    }
  })();

  // Default OFF. ON hanya jika pengguna pernah mengaktifkannya.
  let musicEnabled = saved.music === true;
  let sfxEnabled = saved.sfx === true;
  let musicPausedByOverlay = false;

  const musicTracks = {
    lobby: "assets/audio/lobby.mp3",
    online: "assets/audio/online-meme.mp3"
  };

  const backgroundMusic = new Audio(
    musicTracks[mode] || musicTracks.lobby
  );

  backgroundMusic.loop = true;
  backgroundMusic.preload = "auto";
  backgroundMusic.volume = 0.28;

  const moveSound = new Audio("assets/audio/move.mp3");
  moveSound.preload = "auto";
  moveSound.volume = 0.75;

  function saveSettings() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          music: musicEnabled,
          sfx: sfxEnabled
        })
      );
    } catch {
      // Storage mungkin tidak tersedia.
    }
  }

  function updateButton() {
    const button = document.getElementById(
      "majorChessAudioToggle"
    );

    if (!button) return;

    button.textContent =
      `♫ MUSIC ${musicEnabled ? "ON" : "OFF"} · SFX ${sfxEnabled ? "ON" : "OFF"}`;

    button.setAttribute(
      "aria-label",
      "Toggle background music and move sound"
    );

    button.setAttribute(
      "aria-pressed",
      String(musicEnabled || sfxEnabled)
    );
  }

  async function playMusic() {
    if (
      !musicEnabled ||
      mode === "offline" ||
      musicPausedByOverlay ||
      document.hidden
    ) {
      return;
    }

    try {
      await backgroundMusic.play();
    } catch (error) {
      // Playback bisa ditolak oleh kebijakan browser/WebView.
    }
  }

  function pauseMusic() {
    musicPausedByOverlay = true;
    backgroundMusic.pause();
  }

  function resumeMusic() {
    musicPausedByOverlay = false;
    playMusic();
  }

  // Pause audio ketika aplikasi masuk background.
  let appWasBackgrounded = false;

  function pauseForAppBackground() {
    appWasBackgrounded = true;
    backgroundMusic.pause();
    moveSound.pause();
  }

  function resumeFromAppForeground() {
    if (!appWasBackgrounded) return;

    appWasBackgrounded = false;

    if (!document.hidden) {
      playMusic();
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      pauseForAppBackground();
    } else {
      resumeFromAppForeground();
    }
  });

  window.addEventListener(
    "pagehide",
    pauseForAppBackground
  );

  window.addEventListener("pageshow", () => {
    if (!document.hidden) {
      resumeFromAppForeground();
    }
  });

  function playMove() {
    if (!sfxEnabled) return;

    try {
      moveSound.currentTime = 0;

      const playback = moveSound.play();

      if (playback?.catch) {
        playback.catch(() => {});
      }
    } catch {
      // Abaikan jika audio tidak tersedia.
    }
  }

  // Tombol audio.
  const toggle = document.createElement("button");

  toggle.type = "button";
  toggle.id = "majorChessAudioToggle";

  toggle.style.cssText = [
    "position:fixed",
    "right:14px",
    "bottom:14px",
    "z-index:9999",
    "background:rgba(8,20,17,.94)",
    "color:#e8c77e",
    "border:1px solid #a98545",
    "border-radius:999px",
    "padding:10px 14px",
    "font:600 11px/1.2 system-ui",
    "letter-spacing:.04em",
    "box-shadow:0 4px 18px #0008",
    "cursor:pointer"
  ].join(";");

  toggle.addEventListener("click", () => {
    // Satu tombol mengaktifkan atau mematikan keduanya.
    const enable = !(musicEnabled || sfxEnabled);

    musicEnabled = enable;
    sfxEnabled = enable;

    if (musicEnabled) {
      playMusic();
    } else {
      backgroundMusic.pause();
    }

    saveSettings();
    updateButton();
  });

  function mount() {
  if (!document.body) return;

  document.body.appendChild(toggle);
  updateButton();
  playMusic();
}

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      mount,
      { once: true }
    );
  } else {
    mount();
  }

  // Tidak ada autoplay atau pemicu audio otomatis saat startup.

  window.MajorChessAudio = {
    move: playMove,

    pauseMusic,
    resumeMusic,

    setMusicEnabled(enabled) {
      musicEnabled = Boolean(enabled);

      if (musicEnabled) {
        playMusic();
      } else {
        backgroundMusic.pause();
      }

      saveSettings();
      updateButton();
    },

    setSfxEnabled(enabled) {
      sfxEnabled = Boolean(enabled);

      saveSettings();
      updateButton();
    }
  };
})();
