
function renderBoard() {
  const board = $("board");
  board.innerHTML = "";

  if (!match || !myColor) return;

  const boardArray = chess.board();
  const isBlack = myColor === "b";

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {

      const actualRow = isBlack ? 7 - row : row;
      const actualCol = isBlack ? 7 - col : col;

      const squarePosition =
        "abcdefgh"[actualCol] + (8 - actualRow);

      const piece = boardArray[actualRow][actualCol];

      const button = document.createElement("button");
      button.type = "button";

      button.className =
        "sq " +
        ((actualRow + actualCol) % 2 === 0 ? "light" : "dark");

      if (selected === squarePosition) {
        button.classList.add("selected");
      }

      if (legalMoves.some(move => move.to === squarePosition)) {
        button.classList.add(piece ? "capture" : "legal");
      }

      button.disabled =
        match.status !== "playing" ||
        chess.turn() !== myColor ||
        submitting;

      if (piece) {
        const image = document.createElement("img");
        image.src = `assets/pieces/${PIECES[piece.color + piece.type]}`;
        image.alt = `${piece.color}${piece.type}`;
        image.draggable = false;
        button.appendChild(image);
      }

      button.addEventListener("click", () => {
        handleSquare(squarePosition);
      });

      board.appendChild(button);
    }
  }

  // Koordinat horizontal
  const files = isBlack
    ? ["H", "G", "F", "E", "D", "C", "B", "A"]
    : ["A", "B", "C", "D", "E", "F", "G", "H"];

  document.querySelectorAll(".board-coordinates").forEach(element => {
    element.innerHTML = files.map(file => `<span>${file}</span>`).join("");
  });

  // Koordinat vertikal
  const ranks = isBlack
    ? ["1", "2", "3", "4", "5", "6", "7", "8"]
    : ["8", "7", "6", "5", "4", "3", "2", "1"];

  $(".rank-numbers").innerHTML =
    ranks.map(rank => `<span>${rank}</span>`).join("");

  // Move history
  const history = chess.history();
  $("moveHistory").replaceChildren();

  for (let i = 0; i < history.length; i += 2) {
    const li = document.createElement("li");
    li.textContent =
      `${Math.floor(i / 2) + 1}. ${history[i] || ""} ${history[i + 1] || ""}`;
    $("moveHistory").append(li);
  }
}
