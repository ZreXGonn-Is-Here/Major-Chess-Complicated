
import { auth, db, authPersistenceReady } from "./firebase-config.js";
import { Chess } from "./vendor/chess.js";

import {
  ref,
  onValue,
  runTransaction,
  push,
  set
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js";

import { saveRankedResult } from "./ranked-result.js";

const $ = id => document.getElementById(id);

const matchId = new URLSearchParams(location.search).get("match");

const START_FEN =
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

const PIECES = {
  wk:"wK.png", wq:"wQ.png", wr:"wR.png",
  wb:"wB.png", wn:"wN.png", wp:"wP.png",
  bk:"bK.png", bq:"bQ.png", br:"bR.png",
  bb:"bB.png", bn:"bN.png", bp:"bP.png"
};

let user = null;
let match = null;
let myColor = null;
let chess = new Chess(START_FEN);

let selected = null;
let legalMoves = [];

let unsubscribe = null;
let unsubscribeChat = null;
let timer = null;

let submitting = false;
let resultSaving = false;
let resultShown = false;
let lastMoveSignature = null;
let initialSnapshot = true;
let confirmCallback = null;

// ==================================
// BASIC HELPERS
// ==================================

function message(value) {
  $("gameMessage").textContent = value;
}

function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));

  return `${String(Math.floor(total / 60)).padStart(2,"0")}:${String(total % 60).padStart(2,"0")}`;
}

function remaining(color) {
  if (!match) return 0;

  const elapsed =
    match.status === "playing" && match.turn === color
      ? (Date.now() - Number(match.turnStartedAt || Date.now())) / 1000
      : 0;

  return Math.max(
    0,
    Number(match.clocks?.[color] || 0) - elapsed
  );
}

function renderClocks() {
  if (!match) return;

  $("whiteClock").textContent = formatClock(remaining("w"));
  $("blackClock").textContent = formatClock(remaining("b"));
}

// ==================================
// CUSTOM CONFIRMATION MODAL
// ==================================

function askConfirmation(title, text, callback) {
  $("confirmTitle").textContent = title;
  $("confirmMessage").textContent = text;

  confirmCallback = callback;

  $("confirmModal").hidden = false;
}

function closeConfirmation(accepted) {
  $("confirmModal").hidden = true;

  const callback = confirmCallback;
  confirmCallback = null;

  if (accepted && callback) {
    callback();
  }
}

$("confirmCancel").addEventListener("click", () => {
  closeConfirmation(false);
});

$("confirmAccept").addEventListener("click", () => {
  closeConfirmation(true);
});

// ==================================
// BOARD
// ==================================

function renderBoard() {
  const board = $("board");

  if (!board || !match || !myColor) return;

  board.replaceChildren();

  const state = chess.board();
  const flipped = myColor === "b";

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {

      const actualRow = flipped ? 7 - row : row;
      const actualCol = flipped ? 7 - col : col;

      const position =
        "abcdefgh"[actualCol] + (8 - actualRow);

      const piece = state[actualRow][actualCol];

      const square = document.createElement("button");

      square.type = "button";
      square.className =
        "sq " +
        ((actualRow + actualCol) % 2 === 0 ? "light" : "dark");

      if (selected === position) {
        square.classList.add("selected");
      }

      const possible = legalMoves.find(
        move => move.to === position
      );

      if (possible) {
        square.classList.add(piece ? "capture" : "legal");
      }

      square.disabled =
        match.status !== "playing" ||
        chess.turn() !== myColor ||
        submitting;

      if (piece) {
        const img = document.createElement("img");

        img.src = `assets/pieces/${PIECES[piece.color + piece.type]}`;
        img.alt = `${piece.color}${piece.type}`;
        img.draggable = false;

        square.appendChild(img);
      }

      square.addEventListener("click", () => {
        handleSquare(position);
      });

      board.appendChild(square);
    }
  }

  const files = flipped
    ? ["H","G","F","E","D","C","B","A"]
    : ["A","B","C","D","E","F","G","H"];

  const ranks = flipped
    ? ["1","2","3","4","5","6","7","8"]
    : ["8","7","6","5","4","3","2","1"];

  document.querySelectorAll(".board-coordinates").forEach(element => {
    element.replaceChildren();

    files.forEach(file => {
      const span = document.createElement("span");
      span.textContent = file;
      element.appendChild(span);
    });
  });

  const rankNumbers = document.querySelector(".rank-numbers");

  if (rankNumbers) {
    rankNumbers.replaceChildren();

    ranks.forEach(rank => {
      const span = document.createElement("span");
      span.textContent = rank;
      rankNumbers.appendChild(span);
    });
  }

  const history = chess.history();

  $("moveHistory").replaceChildren();

  for (let i = 0; i < history.length; i += 2) {
    const li = document.createElement("li");

    li.textContent =
      `${Math.floor(i / 2) + 1}. ${history[i] || ""} ${history[i + 1] || ""}`;

    $("moveHistory").appendChild(li);
  }
}

// ==================================
// AUDIO: DETECT NEW MOVES
// ==================================

function detectMoveSound() {
  const moves = match?.moves || [];

  const last = moves[moves.length - 1];

  if (!last) return;

  const signature =
    `${last.by || ""}-${last.from || ""}-${last.to || ""}-${last.at || ""}`;

  if (initialSnapshot) {
    lastMoveSignature = signature;
    return;
  }

  if (signature !== lastMoveSignature) {
    window.MajorChessAudio?.move();
    lastMoveSignature = signature;
  }
}

// ==================================
// MATCH RENDERING
// ==================================

function renderMatch() {
  if (!match) return;

  detectMoveSound();

  chess = new Chess(match.fen || START_FEN);

  $("whiteName").textContent =
    match.players?.w?.username || "White";

  $("blackName").textContent =
    match.players?.b?.username || "Black";

  $("timeControlLabel").textContent =
    match.timeControl || "--";

  $("matchStatus").textContent =
    match.status === "playing"
      ? (match.turn === "w" ? "WHITE TO MOVE" : "BLACK TO MOVE")
      : "MATCH FINISHED";

  $("gameMessage").textContent =
    match.status === "playing"
      ? (match.turn === myColor ? "Your turn" : "Waiting for opponent")
      : (match.result?.reason || "Match complete");

  renderBoard();
  renderClocks();

  if (match.status === "finished") {
    showResult();
    saveMyResult();
  }
}

// ==================================
// MOVE INTERACTION
// ==================================

function handleSquare(square) {
  if (
    !match ||
    match.status !== "playing" ||
    chess.turn() !== myColor ||
    submitting
  ) return;

  const piece = chess.get(square);

  if (!selected) {
    if (piece?.color === myColor) {
      selected = square;
      legalMoves = chess.moves({
        square,
        verbose: true
      });

      renderBoard();
    }

    return;
  }

  if (piece?.color === myColor) {
    selected = square;
    legalMoves = chess.moves({
      square,
      verbose: true
    });

    renderBoard();
    return;
  }

  const options = legalMoves.filter(
    move => move.to === square
  );

  if (!options.length) {
    selected = null;
    legalMoves = [];
    renderBoard();
    return;
  }

  let promotion = "q";

  if (options.some(move => move.promotion)) {
    const choice = prompt(
      "Promosi: q=Queen, r=Rook, b=Bishop, n=Knight",
      "q"
    );

    if (!["q","r","b","n"].includes(choice)) return;

    promotion = choice;
  }

  submitMove(selected, square, promotion);
}

// ==================================
// SUBMIT MOVE
// ==================================

async function submitMove(from, to, promotion) {
  submitting = true;
  renderBoard();

  const now = Date.now();

  try {
    const transaction = await runTransaction(
      ref(db, `rankedMatches/${matchId}`),

      current => {
        if (
          !current ||
          current.status !== "playing" ||
          current.turn !== myColor
        ) return;

        const elapsed = Math.max(
          0,
          (now - Number(current.turnStartedAt || now)) / 1000
        );

        const clockLeft = Math.max(
          0,
          Number(current.clocks?.[myColor] || 0) - elapsed
        );

        if (clockLeft <= 0) return;

        const game = new Chess(current.fen || START_FEN);

        let move;

        try {
          move = game.move({
            from,
            to,
            promotion
          });
        } catch {
          return;
        }

        if (!move) return;

        const next = {
          ...current,

          fen: game.fen(),

          moves: [
            ...(current.moves || []),
            {
              from,
              to,
              promotion,
              san: move.san,
              by: user.uid,
              at: now
            }
          ],

          clocks: {
            ...current.clocks,
            [myColor]:
              clockLeft + Number(current.incrementSeconds || 0)
          },

          turn: game.turn(),
          turnStartedAt: now
        };

        if (game.isGameOver()) {
          const winner = game.isCheckmate()
            ? (game.turn() === "w" ? "b" : "w")
            : null;

          next.status = "finished";

          next.result = {
            winner,
            draw: !winner,
            reason: game.isCheckmate()
              ? "Checkmate"
              : game.isStalemate()
                ? "Stalemate"
                : game.isThreefoldRepetition()
                  ? "Threefold repetition"
                  : game.isInsufficientMaterial()
                    ? "Insufficient material"
                    : "Draw"
          };

          next.finishedAt = now;
        }

        return next;
      },

      { applyLocally: false }
    );

    if (!transaction.committed) {
      throw new Error(
        "Langkah ditolak. Giliran berubah atau waktu habis."
      );
    }

    selected = null;
    legalMoves = [];

    match = transaction.snapshot.val();

    renderMatch();

  } catch (error) {
    message(error.message);

    selected = null;
    legalMoves = [];

  } finally {
    submitting = false;
    renderBoard();
  }
}

// ==================================
// FINISH MATCH
// ==================================

async function finishMatch(winner, reason) {
  if (!match || match.status !== "playing") return;

  const now = Date.now();

  const transaction = await runTransaction(
    ref(db, `rankedMatches/${matchId}`),

    current => {
      if (!current || current.status !== "playing") return;

      return {
        ...current,
        status: "finished",
        result: {
          winner,
          draw: !winner,
          reason
        },
        finishedAt: now
      };
    },

    { applyLocally: false }
  );

  if (transaction.committed) {
    match = transaction.snapshot.val();
    renderMatch();
  }
}

// ==================================
// ELO RESULT
// ==================================

async function saveMyResult() {
  if (
    resultSaving ||
    !match ||
    match.status !== "finished" ||
    !user ||
    !myColor
  ) return;

  resultSaving = true;

  const outcome = match.result?.draw
    ? "draw"
    : match.result?.winner === myColor
      ? "win"
      : "loss";

  try {
    const saved = await saveRankedResult({
      db,
      uid: user.uid,
      matchId,
      outcome,
      ref,
      runTransaction
    });

    $("resultText").textContent =
      `${outcome.toUpperCase()} · Elo ${saved.previousElo} → ${saved.newElo} (${saved.delta >= 0 ? "+" : ""}${saved.delta})`;

  } catch (error) {
    $("resultText").textContent =
      `Elo gagal disimpan: ${error.message}`;
  }
}

// ==================================
// VICTORY / DEFEAT VIDEO
// ==================================

function showResult() {
  if (resultShown) return;

  resultShown = true;

  const result = match.result || {};

  const outcome = result.draw
    ? "draw"
    : result.winner === myColor
      ? "win"
      : "lose";

  $("resultTitle").textContent =
    outcome === "win"
      ? "VICTORY"
      : outcome === "lose"
        ? "DEFEAT"
        : "DRAW";

  $("resultText").textContent =
    result.reason || "Match complete";

  const video = $("resultVideo");

  video.pause();
  video.removeAttribute("src");

  if (outcome === "win" || outcome === "lose") {
    video.src = `assets/video/${outcome}.mp4`;
    video.hidden = false;
    video.load();
  } else {
    video.hidden = true;
  }

  window.MajorChessAudio?.pauseMusic();

  $("result").hidden = false;

  if (outcome !== "draw") {
    const playback = video.play();

    if (playback?.catch) {
      playback.catch(() => {
        $("videoHint").textContent =
          "Tekan tombol play untuk memutar video.";
      });
    }
  }
}

// ==================================
// CHAT
// ==================================

function renderChat(messages) {
  const container = $("chatMessages");

  if (!container) return;

  container.replaceChildren();

  const entries = Object.entries(messages || {})
    .sort((a, b) =>
      Number(a[1]?.createdAt || 0) -
      Number(b[1]?.createdAt || 0)
    )
    .slice(-50);

  if (!entries.length) {
    const empty = document.createElement("p");
    empty.className = "chat-empty";
    empty.textContent = "Belum ada pesan.";
    container.appendChild(empty);
    return;
  }

  for (const [, item] of entries) {
    if (!item || typeof item.text !== "string") continue;

    const article = document.createElement("article");

    article.className =
      "chat-message" +
      (item.uid === user.uid ? " mine" : "");

    const meta = document.createElement("div");
    meta.className = "chat-meta";

    const name = document.createElement("strong");
    name.textContent = item.name || "Player";

    const time = document.createElement("span");
    time.textContent =
      new Date(item.createdAt || Date.now())
        .toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit"
        });

    const body = document.createElement("p");
    body.textContent = item.text;

    meta.append(name, time);
    article.append(meta, body);

    container.appendChild(article);
  }

  container.scrollTop = container.scrollHeight;
}

function startChatListener() {
  if (unsubscribeChat) {
    unsubscribeChat();
    unsubscribeChat = null;
  }

  $("chatState").textContent = "CONNECTING";

  unsubscribeChat = onValue(
    ref(db, `rankedMatches/${matchId}/chat`),

    snapshot => {
      renderChat(snapshot.val() || {});
      $("chatState").textContent = "LIVE";
    },

    error => {
      $("chatState").textContent = "CHAT ERROR";
      console.error("Ranked chat:", error);
    }
  );
}

async function sendChatMessage(event) {
  event.preventDefault();

  const input = $("chatInput");
  const text = input.value.trim();

  if (!text || !user || !match || !myColor) return;
  if (text.length > 300) return;

  try {
    const messageRef = push(
      ref(db, `rankedMatches/${matchId}/chat`)
    );

    await set(messageRef, {
      uid: user.uid,
      name:
        match.players?.[myColor]?.username ||
        user.displayName ||
        "Player",
      text,
      createdAt: Date.now()
    });

    input.value = "";

  } catch (error) {
    $("chatState").textContent = "SEND FAILED";
    message("Chat gagal dikirim: " + error.message);
  }
}

$("chatForm").addEventListener(
  "submit",
  sendChatMessage
);

// ==================================
// CLOCK
// ==================================

async function tick() {
  if (!match || match.status !== "playing") return;

  renderClocks();

  if (remaining(match.turn) <= 0) {
    const loser = match.turn;

    await finishMatch(
      loser === "w" ? "b" : "w",
      "Timeout"
    );
  }
}

// ==================================
// START
// ==================================

async function start() {
  if (!matchId) {
    throw new Error("Match ID tidak ditemukan.");
  }

  await authPersistenceReady;
  await auth.authStateReady();

  user = auth.currentUser;

  if (!user || user.isAnonymous) {
    throw new Error("Login akun permanen diperlukan.");
  }

  unsubscribe = onValue(
    ref(db, `rankedMatches/${matchId}`),

    snapshot => {
      const value = snapshot.val();

      if (!value) {
        message("Match tidak ditemukan.");
        return;
      }

      match = value;

      myColor =
        match.players?.w?.uid === user.uid
          ? "w"
          : match.players?.b?.uid === user.uid
            ? "b"
            : null;

      if (!myColor) {
        message("Akun ini bukan peserta pertandingan.");
        return;
      }

      renderMatch();

      if (initialSnapshot) {
        initialSnapshot = false;
        startChatListener();
      }
    },

    error => {
      message("Koneksi gagal: " + error.message);
    }
  );

  timer = setInterval(tick, 250);
}

// ==================================
// BUTTONS
// ==================================

$("resignBtn").addEventListener("click", () => {
  if (!match || match.status !== "playing") return;

  askConfirmation(
    "MENYERAH?",
    "Apakah kamu yakin ingin menyerah dalam pertandingan ini?",
    () => {
      finishMatch(
        myColor === "w" ? "b" : "w",
        "Resignation"
      ).catch(error => message(error.message));
    }
  );
});

$("leaveBtn").addEventListener("click", () => {
  askConfirmation(
    "KELUAR MATCH?",
    "Pertandingan tetap berjalan meskipun kamu meninggalkan halaman ini.",
    () => {
      location.href = "ranked.html";
    }
  );
});

window.addEventListener("pagehide", () => {
  if (unsubscribe) unsubscribe();
  if (unsubscribeChat) unsubscribeChat();
  if (timer) clearInterval(timer);

  const video = $("resultVideo");

  if (video) video.pause();
});

start().catch(error => {
  message(error.message);
});
