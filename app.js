
const chess = new Chess();

const $ = (id) => document.getElementById(id);

const setupScreen = $("setupScreen");
const gameScreen = $("gameScreen");
const boardElement = $("board");
const historyElement = $("moveHistory");

let selectedSquare = null;
let legalMoves = [];
let flipped = false;
let pendingPromotion = null;
let lastMove = null;
let gameStarted = false;

let players = {
  w: "Player 1",
  b: "Player 2"
};

const pieceImages = {
  wk: "wK.png",
  wq: "wQ.png",
  wr: "wR.png",
  wb: "wB.png",
  wn: "wN.png",
  wp: "wP.png",
  bk: "bK.png",
  bq: "bQ.png",
  br: "bR.png",
  bb: "bB.png",
  bn: "bN.png",
  bp: "bP.png"
};

const pieceSymbols = {
  wk: "♔", wq: "♕", wr: "♖",
  wb: "♗", wn: "♘", wp: "♙",
  bk: "♚", bq: "♛", br: "♜",
  bb: "♝", bn: "♞", bp: "♟"
};

function currentPlayer() {
  return chess.turn();
}

function playerName(color) {
  return players[color];
}

function startGame() {
  players.w = $("whiteName").value.trim() || "Player 1";
  players.b = $("blackName").value.trim() || "Player 2";

  chess.reset();

  selectedSquare = null;
  legalMoves = [];
  flipped = false;
  lastMove = null;
  gameStarted = true;

  $("whitePlayerDisplay").textContent = players.w;
  $("blackPlayerDisplay").textContent = players.b;

  setupScreen.hidden = true;
  gameScreen.hidden = false;
  $("resultModal").hidden = true;

  renderBoard();
  updateGameStatus();
  updateHistory();
}

function renderBoard() {
  boardElement.innerHTML = "";

  const board = chess.board();

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {

      const actualRow = flipped ? 7 - row : row;
      const actualCol = flipped ? 7 - col : col;

      const file = "abcdefgh"[actualCol];
      const rank = 8 - actualRow;
      const squareName = file + rank;

      const piece = board[actualRow][actualCol];

      const square = document.createElement("button");

      square.type = "button";
      square.className =
        "square " +
        ((actualRow + actualCol) % 2 === 0 ? "light" : "dark");

      square.dataset.square = squareName;
      square.setAttribute(
        "aria-label",
        piece
          ? `${squareName}, ${piece.color === "w" ? "white" : "black"} ${piece.type}`
          : squareName
      );

      if (selectedSquare === squareName) {
        square.classList.add("selected");
      }

      if (
        lastMove &&
        (lastMove.from === squareName || lastMove.to === squareName)
      ) {
        square.classList.add("last-move");
      }

      const targetMove = legalMoves.find(
        move => move.to === squareName
      );

      if (targetMove) {
        square.classList.add(
          piece ? "capture-target" : "legal-target"
        );
      }

      if (piece) {
        const key = piece.color + piece.type;
        const image = document.createElement("img");

        image.className = "chess-piece";
        image.src = "assets/pieces/" + pieceImages[key];
        image.alt = key;
        image.draggable = false;

        image.onerror = function () {
          this.replaceWith(
            document.createTextNode(pieceSymbols[key])
          );
        };

        square.appendChild(image);
      }

      square.addEventListener("click", () => {
        handleSquareClick(squareName);
      });

      boardElement.appendChild(square);
    }
  }

  updateCoordinates();
}

function updateCoordinates() {
  const ranks = $("rankCoordinates");

  if (ranks) {
    ranks.innerHTML = "";

    const values = flipped
      ? [1, 2, 3, 4, 5, 6, 7, 8]
      : [8, 7, 6, 5, 4, 3, 2, 1];

    values.forEach(number => {
      const span = document.createElement("span");
      span.textContent = number;
      ranks.appendChild(span);
    });
  }

  document.querySelectorAll(
    ".top-coordinates, .bottom-coordinates"
  ).forEach(element => {
    const files = flipped
      ? ["h", "g", "f", "e", "d", "c", "b", "a"]
      : ["a", "b", "c", "d", "e", "f", "g", "h"];

    element.innerHTML = "";

    files.forEach(file => {
      const span = document.createElement("span");
      span.textContent = file;
      element.appendChild(span);
    });
  });
}

function handleSquareClick(square) {
  if (!gameStarted || chess.isGameOver()) return;
  if (pendingPromotion) return;

  const piece = chess.get(square);

  if (selectedSquare) {

    const move = legalMoves.find(
      item => item.to === square
    );

    if (move) {

      if (move.flags.includes("p")) {
        pendingPromotion = {
          from: selectedSquare,
          to: square
        };

        $("promotionModal").hidden = false;
        return;
      }

      executeMove(selectedSquare, square);
      return;
    }

    if (piece && piece.color === currentPlayer()) {
      selectPiece(square);
      return;
    }

    clearSelection();
    return;
  }

  if (piece && piece.color === currentPlayer()) {
    selectPiece(square);
  }
}

function selectPiece(square) {
  selectedSquare = square;

  legalMoves = chess.moves({
    square: square,
    verbose: true
  });

  renderBoard();
}

function clearSelection() {
  selectedSquare = null;
  legalMoves = [];
  renderBoard();
}

function executeMove(from, to, promotion = "q") {
  try {
    const move = chess.move({
      from,
      to,
      promotion
    });

    if (!move) return;

    lastMove = {
      from: move.from,
      to: move.to
    };

    selectedSquare = null;
    legalMoves = [];
    pendingPromotion = null;

    $("promotionModal").hidden = true;

    renderBoard();
    updateGameStatus();
    updateHistory();

    if (chess.isGameOver()) {
      setTimeout(showResult, 350);
    }

  } catch (error) {
    console.error("Move error:", error);
  }
}

function updateGameStatus() {
  const turn = currentPlayer();
  const name = playerName(turn);

  let status = `${name}'s turn`;

  if (chess.isCheckmate()) {
    status = "CHECKMATE";
  } else if (chess.isStalemate()) {
    status = "STALEMATE";
  } else if (chess.isDraw()) {
    status = "DRAW";
  } else if (chess.in_check()) {
    status = `${name} is in check!`;
  }

  $("gameStatus").textContent = status;
  $("turnDisplay").textContent =
    turn === "w" ? "WHITE" : "BLACK";

  $("moveCount").textContent =
    Math.floor(chess.history().length / 2);

  $("whiteTurnLabel").classList.toggle(
    "active-turn",
    turn === "w" && !chess.isGameOver()
  );

  $("blackTurnLabel").classList.toggle(
    "active-turn",
    turn === "b" && !chess.isGameOver()
  );

  $("gameStatusDot").style.background =
    chess.isGameOver() ? "#d6b66f" : "#56c98b";
}

function updateHistory() {
  const history = chess.history({
    verbose: true
  });

  historyElement.innerHTML = "";

  if (!history.length) {
    historyElement.innerHTML =
      '<p class="empty-history">No moves yet.</p>';
  }

  for (let i = 0; i < history.length; i += 2) {
    const row = document.createElement("div");
    row.className = "history-row";

    const number = document.createElement("span");
    number.textContent = `${Math.floor(i / 2) + 1}.`;

    const white = document.createElement("strong");
    white.textContent = history[i].san;

    const black = document.createElement("strong");
    black.textContent = history[i + 1]
      ? history[i + 1].san
      : "—";

    row.append(number, white, black);
    historyElement.appendChild(row);
  }

  $("historyCount").textContent =
    `${history.length} MOVES`;

  historyElement.scrollTop = historyElement.scrollHeight;
}

function undoMove() {
  if (!gameStarted || pendingPromotion) return;

  const move = chess.undo();

  if (!move) return;

  lastMove = null;
  selectedSquare = null;
  legalMoves = [];

  const previous = chess.history({
    verbose: true
  });

  if (previous.length) {
    const last = previous[previous.length - 1];

    lastMove = {
      from: last.from,
      to: last.to
    };
  }

  $("resultModal").hidden = true;

  renderBoard();
  updateGameStatus();
  updateHistory();
}

function flipBoard() {
  flipped = !flipped;
  renderBoard();
}

function restartMatch() {
  if (!gameStarted) return;

  chess.reset();

  selectedSquare = null;
  legalMoves = [];
  pendingPromotion = null;
  lastMove = null;

  $("promotionModal").hidden = true;
  $("resultModal").hidden = true;

  renderBoard();
  updateGameStatus();
  updateHistory();
}

function showResult() {
  let title = "DRAW";
  let message = "The match ended in a draw.";
  let symbol = "♔";

  if (chess.isCheckmate()) {
    const winner = chess.turn() === "w" ? "Black" : "White";
    const winnerName = chess.turn() === "w"
      ? players.b
      : players.w;

    title = `${winner} Wins!`;
    message = `${winnerName} has won by checkmate.`;
    symbol = winner === "White" ? "♔" : "♚";

  } else if (chess.isStalemate()) {
    message = "The match ended in stalemate.";

  } else if (chess.isThreefoldRepetition()) {
    message = "Draw by threefold repetition.";

  } else if (chess.isInsufficientMaterial()) {
    message = "Draw by insufficient material.";

  } else if (chess.isDraw()) {
    message = "The match ended in a draw.";
  }

  $("resultTitle").textContent = title;
  $("resultMessage").textContent = message;
  $("resultSymbol").textContent = symbol;

  $("resultModal").hidden = false;
}

function backToLobby() {
  gameStarted = false;

  $("resultModal").hidden = true;
  $("promotionModal").hidden = true;

  gameScreen.hidden = true;
  setupScreen.hidden = false;
}

// EVENT LISTENERS

$("startBtn").addEventListener("click", startGame);

$("undoBtn").addEventListener("click", undoMove);

$("flipBtn").addEventListener("click", flipBoard);

$("restartBtn").addEventListener("click", restartMatch);

$("backBtn").addEventListener("click", backToLobby);

$("resultRestartBtn").addEventListener(
  "click",
  restartMatch
);

$("resultLobbyBtn").addEventListener(
  "click",
  backToLobby
);

document.querySelectorAll(".promotion-btn").forEach(button => {
  button.addEventListener("click", () => {
    if (!pendingPromotion) return;

    const move = pendingPromotion;

    executeMove(
      move.from,
      move.to,
      button.dataset.piece
    );
  });
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    if (!$("promotionModal").hidden) return;
    if (!$("resultModal").hidden) return;

    clearSelection();
  }
});

// INITIAL STATE

renderBoard();
