
import {
  auth,
  db,
  authPersistenceReady
} from "./firebase-config.js";

import {
  ref,
  get,
  onValue,
  remove,
  runTransaction
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js";

import {
  RANKED_CLASSES,
  clampElo,
  getRankLabel,
  getRankedClass
} from "./ranked-config.js";

const $ = id => document.getElementById(id);

let profile = null;
let queueRef = null;
let queueUnsub = null;
let searching = false;
let initPromise = null;

function message(text) {
  $("rankMessage").textContent = text;
}

function drawClasses() {
  $("classList").innerHTML = "";

  for (const c of RANKED_CLASSES) {
    const row = document.createElement("div");
    row.className = "class-row";

    row.innerHTML = `
      <span>${c.name}</span>
      <b>${c.min}–${c.max}</b>
    `;

    $("classList").append(row);
  }
}

async function init() {
  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    // Tunggu persistensi dan pemulihan sesi Firebase.
    await authPersistenceReady;
    await auth.authStateReady();

    const user = auth.currentUser;

    // Ranked hanya menerima akun permanen.
    // Jangan membuat Guest atau mengganti akun.
    if (!user || user.isAnonymous) {
      profile = null;
      render();

      throw new Error(
        "Akun Google belum terdeteksi. Kembali ke menu dan login ulang."
      );
    }

    const snap = await get(
      ref(db, `users/${user.uid}`)
    );

    const savedProfile = snap.val() || {};

    profile = {
      username:
        savedProfile.username ||
        user.displayName ||
        "Player",

      avatar:
        savedProfile.avatar ||
        "avatar-01.png",

      elo: clampElo(savedProfile.elo ?? 200)
    };

    render();

    return user;
  })();

  try {
    return await initPromise;
  } catch (error) {
    initPromise = null;
    throw error;
  }
}

function render() {
  const elo = clampElo(profile?.elo ?? 200);
  const cls = getRankedClass(elo);

  $("rankElo").textContent = elo;
  $("rankTitle").textContent = getRankLabel(elo);

  $("rankClass").textContent =
    `${cls.name} · ${cls.min}–${cls.max}`;
}

async function stopSearch() {
  if (queueUnsub) {
    queueUnsub();
    queueUnsub = null;
  }

  if (queueRef) {
    await remove(queueRef).catch(() => {});
    queueRef = null;
  }

  searching = false;
  $("findMatch").textContent = "FIND RANKED MATCH";
}

async function findMatch() {
  try {
    message("Memeriksa akun...");

    const user = await init();

    if (!user || user.isAnonymous) {
      throw new Error(
        "Ranked hanya tersedia untuk akun permanen."
      );
    }

    const elo = clampElo(profile.elo);
    const cls = getRankedClass(elo);
    const control = $("timeControl").value;

    const safeControl = control.replace(
      /[^a-zA-Z0-9]/g,
      "_"
    );

    const slot = ref(
      db,
      `rankedQueue/${cls.id}/${safeControl}`
    );

    queueRef = slot;

    const myPlayer = {
      uid: user.uid,
      username: profile.username,
      avatar: profile.avatar,
      elo
    };

    message("Mencari lawan...");

    const result = await runTransaction(
      slot,
      current => {
        const now = Date.now();

        // Buat antrean jika belum ada atau sudah kedaluwarsa.
        if (
          !current ||
          !current.waiting ||
          now - Number(current.waiting.createdAt || 0) > 120000 ||
          current.waiting.uid === user.uid
        ) {
          return {
            waiting: {
              ...myPlayer,
              createdAt: now
            },
            status: "waiting"
          };
        }

        // Pasangkan dengan pemain yang sedang menunggu.
        return {
          status: "paired",
          match: {
            classId: cls.id,
            timeControl: control,
            players: [
              current.waiting,
              myPlayer
            ],
            createdAt: now
          }
        };
      }
    );

    if (!result.committed) {
      throw new Error(
        "Queue transaction tidak tersimpan."
      );
    }

    const queueData = result.snapshot.val();

    if (queueData?.status === "paired") {
      message(
        "Lawan ditemukan. Integrasi papan Ranked dan pencatatan hasil belum tersedia."
      );

      queueRef = null;
      return;
    }

    searching = true;

    $("findMatch").textContent = "CANCEL SEARCH";

    message(
      `Mencari lawan ${cls.name} · ${control}...`
    );

    queueUnsub = onValue(
      slot,
      snapshot => {
        const data = snapshot.val();

        if (
          data?.status === "paired" &&
          data.match?.players?.some(
            player => player.uid === user.uid
          )
        ) {
          message(
            "Lawan ditemukan. Integrasi papan Ranked dan pencatatan hasil belum tersedia."
          );

          searching = false;

          $("findMatch").textContent =
            "FIND RANKED MATCH";

          if (queueUnsub) {
            queueUnsub();
            queueUnsub = null;
          }

          queueRef = null;
        }
      },
      error => {
        message("Ranked error: " + error.message);
        stopSearch();
      }
    );

  } catch (error) {
    message("Ranked error: " + error.message);
  }
}

$("findMatch").addEventListener("click", async () => {
  if (searching) {
    await stopSearch();
    message("Pencarian dibatalkan.");
    return;
  }

  await findMatch();
});

window.addEventListener("pagehide", () => {
  if (queueUnsub) {
    queueUnsub();
    queueUnsub = null;
  }

  if (queueRef) {
    remove(queueRef).catch(() => {});
  }
});

drawClasses();

init().catch(error => {
  message(error.message);
});
