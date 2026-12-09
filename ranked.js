
import {
  auth,
  db,
  authPersistenceReady
} from "./firebase-config.js";

import {
  ref,
  get,
  set,
  onValue,
  remove,
  runTransaction,
  push
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js";

import {
  RANKED_CLASSES,
  clampElo,
  getRankLabel,
  getRankedClass
} from "./ranked-config.js";

const $ = id => document.getElementById(id);

const QUEUE_TTL = 120000;

const START_FEN =
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

let profile = null;
let queueRef = null;
let poolRef = null;

let poolUnsub = null;
let matchUnsub = null;

let searching = false;
let starting = false;
let initPromise = null;
let queueState = null;

function message(text) {
  $("rankMessage").textContent = text;
}

function drawClasses() {
  $("classList").replaceChildren();

  for (const item of RANKED_CLASSES) {
    const row = document.createElement("div");
    row.className = "class-row";

    const name = document.createElement("span");
    name.textContent = item.name;

    const range = document.createElement("b");
    range.textContent = `${item.min}–${item.max}`;

    row.append(name, range);
    $("classList").append(row);
  }
}

async function init() {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    await authPersistenceReady;
    await auth.authStateReady();

    const user = auth.currentUser;

    if (!user || user.isAnonymous) {
      throw new Error(
        "Ranked hanya tersedia untuk akun permanen."
      );
    }

    const snapshot = await get(
      ref(db, `users/${user.uid}`)
    );

    const saved = snapshot.val() || {};

    profile = {
      username:
        saved.username ||
        user.displayName ||
        "Player",

      avatar:
        saved.avatar ||
        "avatar-01.png",

      elo: clampElo(saved.elo ?? 200)
    };

    renderProfile();

    return user;
  })();

  try {
    return await initPromise;
  } catch (error) {
    initPromise = null;
    throw error;
  }
}

function renderProfile() {
  const elo = clampElo(profile?.elo ?? 200);
  const rank = getRankedClass(elo);

  $("rankElo").textContent = String(elo);
  $("rankTitle").textContent = getRankLabel(elo);

  $("rankClass").textContent =
    `${rank.name} · ${rank.min}–${rank.max}`;
}

function stopListeners() {
  if (poolUnsub) {
    poolUnsub();
    poolUnsub = null;
  }

  if (matchUnsub) {
    matchUnsub();
    matchUnsub = null;
  }
}

function openGame(matchId) {
  if (!matchId) return;

  searching = false;
  starting = false;

  stopListeners();

  queueRef = null;
  poolRef = null;

  location.href =
    `ranked-game.html?match=${encodeURIComponent(matchId)}`;
}

function watchMatch(matchId, user) {
  if (!matchId || matchUnsub) return;

  message("Lawan ditemukan. Menyiapkan papan Ranked...");

  matchUnsub = onValue(
    ref(db, `rankedMatches/${matchId}`),

    snapshot => {
      const match = snapshot.val();

      if (!match) {
        message("Menunggu data pertandingan...");
        return;
      }

      const validPlayer =
        match.players?.w?.uid === user.uid ||
        match.players?.b?.uid === user.uid;

      if (!validPlayer) {
        message("Error: akun tidak terdaftar dalam pertandingan.");

        searching = false;
        $("findMatch").textContent = "FIND RANKED MATCH";

        stopListeners();
        return;
      }

      if (match.status === "playing") {
        openGame(matchId);
      } else {
        message("Pertandingan sudah selesai.");
        searching = false;
        $("findMatch").textContent = "FIND RANKED MATCH";
        stopListeners();
      }
    },

    error => {
      message("Match error: " + error.message);
    }
  );
}

function watchQueue(user, rank, control) {
  if (!poolRef || poolUnsub) return;

  poolUnsub = onValue(
    poolRef,

    snapshot => {
      const pool = snapshot.val() || {};
      const ownEntry = pool[user.uid];

      if (!ownEntry) {
        message("Tiket antrean hilang. Silakan cari ulang.");

        searching = false;
        $("findMatch").textContent = "FIND RANKED MATCH";

        stopListeners();
        return;
      }

      queueState = ownEntry.status;

      if (ownEntry.status === "paired" && ownEntry.matchId) {
        watchMatch(ownEntry.matchId, user);
        return;
      }

      if (ownEntry.status === "waiting") {
        message(
          `Mencari lawan ${rank.name} · ${control}...`
        );
      }
    },

    error => {
      message("Queue error: " + error.message);
      cancelSearch();
    }
  );
}

async function cancelSearch() {
  stopListeners();

  const oldRef = queueRef;
  const paired = queueState === "paired";

  queueRef = null;
  poolRef = null;

  searching = false;
  starting = false;

  if (oldRef && !paired) {
    await remove(oldRef).catch(() => {});
  }

  queueState = null;

  $("findMatch").textContent = "FIND RANKED MATCH";
}

async function cleanOldTicket(user) {
  const oldSnapshot = await get(queueRef);
  const oldTicket = oldSnapshot.val();

  if (!oldTicket) return;

  // Tiket paired lama tidak boleh dipakai sebagai pasangan baru.
  if (oldTicket.status === "paired" && oldTicket.matchId) {
    const matchSnapshot = await get(
      ref(db, `rankedMatches/${oldTicket.matchId}`)
    );

    const oldMatch = matchSnapshot.val();

    // Jika pertandingan masih berlangsung, izinkan pemain masuk kembali.
    if (oldMatch?.status === "playing") {
      openGame(oldTicket.matchId);
      return "rejoin";
    }
  }

  // Hapus tiket lama yang sudah selesai atau kedaluwarsa.
  await remove(queueRef);
}

async function findMatch() {
  if (starting || searching) return;

  starting = true;

  try {
    message("Memeriksa akun...");

    const user = await init();

    const control = $("timeControl").value;

    const allowed = [
      "1+0", "1+1", "2+1",
      "3+0", "3+2", "5+0", "5+3",
      "10+0", "10+5", "15+10", "30+0"
    ];

    if (!allowed.includes(control)) {
      throw new Error("Time control tidak valid.");
    }

    const elo = clampElo(profile.elo);
    const rank = getRankedClass(elo);

    const safeControl = control.replace("+", "_");

    const poolPath =
      `rankedQueue/${rank.id}/${safeControl}`;

    poolRef = ref(db, poolPath);
    queueRef = ref(db, `${poolPath}/${user.uid}`);

    // Bersihkan tiket lama sebelum membuat pencarian baru.
    const cleanupResult = await cleanOldTicket(user);

    if (cleanupResult === "rejoin") return;

    const now = Date.now();

    const me = {
      uid: user.uid,
      username: profile.username,
      avatar: profile.avatar,
      elo,
      status: "waiting",
      createdAt: now
    };

    const proposedMatchId =
      push(ref(db, "rankedMatches")).key;

    if (!proposedMatchId) {
      throw new Error("Gagal membuat ID pertandingan.");
    }

    message("Menghubungkan antrean...");

    // Transaksi dilakukan pada seluruh pool agar dua pemain
    // tidak bisa mengambil lawan yang sama secara bersamaan.
    const transaction = await runTransaction(
      poolRef,

      current => {
        const pool =
          current && typeof current === "object"
            ? { ...current }
            : {};

        // Hapus antrean yang sudah kedaluwarsa.
        for (const [uid, entry] of Object.entries(pool)) {
          if (
            entry?.status === "waiting" &&
            now - Number(entry.createdAt || 0) > QUEUE_TTL
          ) {
            delete pool[uid];
          }
        }

        const own = pool[user.uid];

        if (own?.status === "paired" && own.matchId) {
          return;
        }

        // Cari pemain lain yang masih menunggu.
        const candidate = Object.entries(pool)
          .filter(([uid, entry]) =>
            uid !== user.uid &&
            entry?.status === "waiting" &&
            now - Number(entry.createdAt || 0) <= QUEUE_TTL
          )
          .sort((a, b) =>
            Number(a[1].createdAt || 0) -
            Number(b[1].createdAt || 0)
          )[0];

        // Belum ada lawan: simpan tiket dan tunggu.
        if (!candidate) {
          pool[user.uid] = me;
          return pool;
        }

        const [opponentUid, opponent] = candidate;

        const opponentPlayer = {
          uid: opponentUid,
          username: opponent.username || "Player",
          avatar: opponent.avatar || "avatar-01.png",
          elo: clampElo(opponent.elo ?? 200)
        };

        // Pemain pertama menjadi putih.
        pool[opponentUid] = {
          ...opponent,
          status: "paired",
          matchId: proposedMatchId,
          color: "w",
          opponent: me,
          createdBy: user.uid,
          pairedAt: now
        };

        // Pemain kedua menjadi hitam.
        pool[user.uid] = {
          ...me,
          status: "paired",
          matchId: proposedMatchId,
          color: "b",
          opponent: opponentPlayer,
          createdBy: user.uid,
          pairedAt: now
        };

        return pool;
      },

      { applyLocally: false }
    );

    const finalPool = transaction.snapshot?.val() || {};
    let entry = finalPool[user.uid];

    if (!entry) {
      entry = (await get(queueRef)).val();
    }

    if (!entry) {
      throw new Error("Data antrean tidak ditemukan.");
    }

    if (!transaction.committed && entry.status !== "paired") {
      throw new Error(
        "Transaksi gagal. Periksa Firebase Rules."
      );
    }

    queueState = entry.status;

    searching = true;
    starting = false;

    $("findMatch").textContent = "CANCEL SEARCH";

    // Jika sudah dipasangkan, pembuat pasangan membuat data match.
    if (entry.status === "paired" && entry.matchId) {
      if (entry.createdBy === user.uid) {
        const opponent = entry.opponent;

        const [minutes, increment] =
          control.split("+").map(Number);

        const seconds = minutes * 60;

        const match = {
          status: "playing",

          classId: rank.id,
          timeControl: control,

          baseSeconds: seconds,
          incrementSeconds: increment,

          players: {
            w: {
              uid: opponent.uid,
              username: opponent.username,
              avatar: opponent.avatar,
              elo: clampElo(opponent.elo)
            },

            b: {
              uid: user.uid,
              username: profile.username,
              avatar: profile.avatar,
              elo
            }
          },

          fen: START_FEN,
          moves: [],

          clocks: {
            w: seconds,
            b: seconds
          },

          turn: "w",
          turnStartedAt: Date.now(),
          createdAt: Date.now()
        };

        await set(
          ref(db, `rankedMatches/${entry.matchId}`),
          match
        );
      }

      watchMatch(entry.matchId, user);
      return;
    }

    // Belum ada lawan. Tetap menunggu.
    message(
      `Mencari lawan ${rank.name} · ${control}...`
    );

    watchQueue(user, rank, control);

  } catch (error) {
    starting = false;

    message(
      `Ranked error: ${error.code || ""} ${error.message}`
    );

    await cancelSearch();
  }
}

$("findMatch").addEventListener("click", async () => {
  if (searching) {
    await cancelSearch();
    message("Pencarian dibatalkan.");
  } else {
    await findMatch();
  }
});

window.addEventListener("pagehide", () => {
  stopListeners();
});

drawClasses();

init().catch(error => {
  message(error.message);
});
