import { auth, db, authPersistenceReady } from "./firebase-config.js";
import { ref, get, set, onValue, remove, runTransaction, push } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js";
import { RANKED_CLASSES, clampElo, getRankLabel, getRankedClass } from "./ranked-config.js";

const $ = id => document.getElementById(id);
let profile = null, queueRef = null, queueUnsub = null, searching = false, initPromise = null;

function message(value) { $("rankMessage").textContent = value; }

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
    if (!user || user.isAnonymous) throw new Error("Ranked hanya tersedia untuk akun permanen. Login ulang dengan akun Google.");
    const snap = await get(ref(db, `users/${user.uid}`));
    const saved = snap.val() || {};
    profile = {
      username: saved.username || user.displayName || "Player",
      avatar: saved.avatar || "avatar-01.png",
      elo: clampElo(saved.elo ?? 200)
    };
    renderProfile();
    return user;
  })();
  try { return await initPromise; }
  catch (error) { initPromise = null; throw error; }
}

function renderProfile() {
  const elo = clampElo(profile?.elo ?? 200);
  const rank = getRankedClass(elo);
  $("rankElo").textContent = String(elo);
  $("rankTitle").textContent = getRankLabel(elo);
  $("rankClass").textContent = `${rank.name} · ${rank.min}–${rank.max}`;
}

function openGame(matchId) {
  searching = false;
  queueRef = null;
  if (queueUnsub) { queueUnsub(); queueUnsub = null; }
  location.href = `ranked-game.html?match=${encodeURIComponent(matchId)}`;
}

async function cancelSearch() {
  if (queueUnsub) { queueUnsub(); queueUnsub = null; }
  if (queueRef) {
    const oldRef = queueRef;
    queueRef = null;
    await remove(oldRef).catch(() => {});
  }
  searching = false;
  $("findMatch").textContent = "FIND RANKED MATCH";
}

async function findMatch() {
  try {
    message("Memeriksa akun...");
    const user = await init();
    const control = $("timeControl").value;
    if (!/^(1|2|3|5|10|15|30)\+(0|1|2|3|5|10)$/.test(control)) {
      throw new Error("Time control tidak valid.");
    }

    const elo = clampElo(profile.elo);
    const rank = getRankedClass(elo);
    const safeControl = control.replace("+", "_");
    const poolPath = `rankedQueue/${rank.id}/${safeControl}`;
    const myQueueRef = ref(db, `${poolPath}/${user.uid}`);
    queueRef = myQueueRef;

    const me = {
      uid: user.uid,
      username: profile.username,
      avatar: profile.avatar,
      elo,
      status: "waiting",
      createdAt: Date.now()
    };

    message("Mencari lawan...");
    const poolSnap = await get(ref(db, poolPath));
    const entries = poolSnap.val() || {};
    let matched = false;

    for (const [opponentUid, entry] of Object.entries(entries)) {
      if (opponentUid === user.uid || entry?.status !== "waiting") continue;
      if (Date.now() - Number(entry.createdAt || 0) > 120000) {
        await remove(ref(db, `${poolPath}/${opponentUid}`)).catch(() => {});
        continue;
      }

      const matchId = push(ref(db, "rankedMatches")).key;
      const opponentRef = ref(db, `${poolPath}/${opponentUid}`);
      const claim = await runTransaction(opponentRef, current => {
        if (!current || current.status !== "waiting") return;
        if (Date.now() - Number(current.createdAt || 0) > 120000) return;
        return { ...current, status: "paired", matchId, color: "w", opponent: me };
      }, { applyLocally: false });

      if (!claim.committed) continue;

      const opponent = claim.snapshot.val();
      const [minutes, increment] = control.split("+").map(Number);
      const seconds = minutes * 60;
      const match = {
        status: "playing",
        classId: rank.id,
        timeControl: control,
        baseSeconds: seconds,
        incrementSeconds: increment,
        players: {
          w: { uid: opponent.uid, username: opponent.username, avatar: opponent.avatar, elo: opponent.elo },
          b: { uid: me.uid, username: me.username, avatar: me.avatar, elo: me.elo }
        },
        fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        moves: [],
        clocks: { w: seconds, b: seconds },
        turn: "w",
        turnStartedAt: Date.now(),
        createdAt: Date.now()
      };

      await set(ref(db, `rankedMatches/${matchId}`), match);
      await set(myQueueRef, { ...me, status: "paired", matchId, color: "b" });
      openGame(matchId);
      matched = true;
      break;
    }

    if (matched) return;

    await set(myQueueRef, me);
    searching = true;
    $("findMatch").textContent = "CANCEL SEARCH";
    message(`Mencari lawan ${rank.name} · ${control}...`);
    queueUnsub = onValue(myQueueRef, snap => {
      const data = snap.val();
      if (data?.status === "paired" && data.matchId) openGame(data.matchId);
    }, error => {
      message(`Ranked error: ${error.message}`);
      cancelSearch();
    });
  } catch (error) {
    message(`Ranked error: ${error.message}`);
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
  if (queueUnsub) queueUnsub();
});
drawClasses();
init().catch(error => message(error.message));
