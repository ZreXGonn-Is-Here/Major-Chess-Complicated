
import { auth, db, authPersistenceReady } from "./firebase-config.js";
import { Chess } from "./vendor/chess.js";
import {
  ref,
  onValue,
  runTransaction
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js";
import { saveRankedResult } from "./ranked-result.js";

const $ = id => document.getElementById(id);

const matchId = new URLSearchParams(location.search).get("match");

const START_FEN =
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

const PIECES = {
  wk: "wK.png", wq: "wQ.png", wr: "wR.png",
  wb: "wB.png", wn: "wN.png", wp: "wP.png",
  bk: "bK.png", bq: "bQ.png", br: "bR.png",
  bb: "bB.png", bn: "bN.png", bp: "bP.png"
};

let user = null;
let match = null;
let myColor = null;
let chess = new Chess(START_FEN);

let selected = null;
let legalMoves = [];
let unsubscribe = null;
let timer = null;
let submitting = false;
let resultSaving = false;

function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));

  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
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

// ==============================
// BOARD RENDERING
// Mengikuti metode orientasi Online Duel
// ==============================

function renderBoard() {
  const board = $("board");

  if (!board) return;

  board.innerHTML = "";

  if (!match || !myColor) return;

  const boardArray = chess.board();

  const isBlack = myColor === "b";

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {

      const actualRow = isBlack
        ? 7 - row
        : row;

      const actualCol = isBlack
        ? 7 - col
        : col;

      const position =
        "abcdefgh"[actualCol] +
        (8 - actualRow);

      const piece =
        boardArray[actualRow][actualCol];

      const square = document.createElement("button");

      square.type = "button";

      square.className =
        "sq " +
        (
          (actualRow + actualCol) % 2 === 0
            ? "light"
            : "dark"
        );

      if (selected === position) {
        square.classList.add("selected");
      }

      const possible = legalMoves.find(
        move => move.to === position
      );

      if (possible) {
        square.classList.add(
          piece ? "capture" : "legal"
        );
      }

      square.disabled =
        match.status !== "playing" ||
        chess.turn() !== myColor ||
        submitting;

      if (piece) {
        const image = document.createElement("img");

        image.src =
          `assets/pieces/${PIECES[piece.color + piece.type]}`;

        image.alt =
          (piece.color === "w" ? "White " : "Black ") +
          piece.type;

        image.draggable = false;

        image.onerror = () => {
          image.remove();

          square.textContent =
            piece.color === "w" ? "♔" : "♚";
        };

        square.appendChild(image);
      }

      square.addEventListener(
        "click",
        () => handleSquare(position)
      );

      board.appendChild(square);
    }
  }

  // Koordinat horizontal
  const files = isBlack
    ? ["H", "G", "F", "E", "D", "C", "B", "A"]
    : ["A", "B", "C", "D", "E", "F", "G", "H"];

  document.querySelectorAll(".board-coordinates").forEach(element => {
    element.innerHTML = "";

    files.forEach(file => {
      const span = document.createElement("span");

      span.textContent = file;

      element.appendChild(span);
    });
  });

  // Koordinat vertikal
  const ranks = isBlack
    ? ["1", "2", "3", "4", "5", "6", "7", "8"]
    : ["8", "7", "6", "5", "4", "3", "2", "1"];

  const rankNumbers = document.querySelector(".rank-numbers");

  if (rankNumbers) {
    rankNumbers.innerHTML = "";

    ranks.forEach(rank => {
      const span = document.createElement("span");

      span.textContent = rank;

      rankNumbers.appendChild(span);
    });
  }

  // Riwayat langkah
  const history = chess.history();

  $("moveHistory").replaceChildren();

  for (let i = 0; i < history.length; i += 2) {
    const li = document.createElement("li");

    li.textContent =
      `${Math.floor(i / 2) + 1}. ${history[i] || ""} ${history[i + 1] || ""}`;

    $("moveHistory").appendChild(li);
  }
}

// ==============================
// MATCH RENDERING
// ==============================

function renderMatch() {
  if (!match) return;

  chess = new Chess(match.fen || START_FEN);

  $("whiteName").textContent = match.players.w.username;
  $("blackName").textContent = match.players.b.username;

  $("timeControlLabel").textContent = match.timeControl;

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

// ==============================
// SQUARE INTERACTION
// ==============================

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

    if (!["q", "r", "b", "n"].includes(choice)) return;

    promotion = choice;
  }

  submitMove(selected, square, promotion);
}

// ==============================
// SUBMIT MOVE
// ==============================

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

        const game = new Chess(current.fen);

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
        "Langkah ditolak. Giliran mungkin sudah berubah atau waktu habis."
      );
    }

    selected = null;
    legalMoves = [];

    match = transaction.snapshot.val();

    renderMatch();

  } catch (error) {
    $("gameMessage").textContent = error.message;

    selected = null;
    legalMoves = [];

  } finally {
    submitting = false;

    renderBoard();
  }
}

// ==============================
// FINISH MATCH
// ==============================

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

// ==============================
// SAVE ELO RESULT
// ==============================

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
      `Pertandingan selesai, tetapi Elo gagal disimpan: ${error.message}`;
  }
}

// ==============================
// RESULT DISPLAY
// ==============================

function showResult() {
  $("resultTitle").textContent =
    match.result?.draw
      ? "DRAW"
      : match.result?.winner === myColor
        ? "VICTORY"
        : "DEFEAT";

  $("resultText").textContent =
    match.result?.reason || "Match complete";

  $("result").hidden = false;
}

// ==============================
// CLOCK
// ==============================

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

// ==============================
// START
// ==============================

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
        $("gameMessage").textContent = "Match tidak ditemukan.";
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
        $("gameMessage").textContent =
          "Akun ini bukan peserta pertandingan.";

        return;
      }

      renderMatch();
    },

    error => {
      $("gameMessage").textContent = error.message;
    }
  );

  timer = setInterval(tick, 250);
}

// ==============================
// BUTTON EVENTS
// ==============================

$("resignBtn").addEventListener("click", () => {
  if (confirm("Yakin ingin menyerah?")) {
    finishMatch(
      myColor === "w" ? "b" : "w",
      "Resignation"
    ).catch(error => {
      $("gameMessage").textContent = error.message;
    });
  }
});

$("leaveBtn").addEventListener("click", () => {
  if (
    confirm("Keluar dari layar pertandingan? Match tetap berjalan.")
  ) {
    location.href = "ranked.html";
  }
});

window.addEventListener("pagehide", () => {
  if (unsubscribe) unsubscribe();

  if (timer) clearInterval(timer);
});

start().catch(error => {
  $("gameMessage").textContent = error.message;
});
