"use strict";

const {
  SIZE, EMPTY, BLACK, WHITE, createBoard, opponentOf, findWinningLine,
  findForbiddenMove, hasLegalBlackMove, chooseComputerMove,
} = Gomoku;
const STONE_NAMES = ["empty", "black", "white"];
const CELL_LABELS = ["空位", "黑棋", "白棋"];
const DIFFICULTY_LABELS = { easy: "简单", normal: "普通", hard: "困难" };
const FORBIDDEN_LABELS = { overline: "长连", "double-four": "四四", "double-three": "三三" };
const CENTER_INDEX = Math.floor(SIZE * SIZE / 2);
const ARROWS = new Map([
  ["ArrowUp", [-1, 0]],
  ["ArrowDown", [1, 0]],
  ["ArrowLeft", [0, -1]],
  ["ArrowRight", [0, 1]],
]);

const grid = document.querySelector("#board");
const gameLayout = document.querySelector(".game-layout");
const setupForm = document.querySelector("#setup-form");
const playTools = document.querySelector("#play-tools");
const playerSlots = playTools.querySelectorAll(".players li");
const turnPanel = document.querySelector("#turn-panel");
const turnTitle = document.querySelector("#turn-title");
const turnDetail = document.querySelector("#turn-detail");
const moveCount = document.querySelector("#move-count");
const undoButton = document.querySelector("#undo");

const buttons = [];
const moves = [];
let board = createBoard();
let activeIndex = CENTER_INDEX;
let settings = null;
let outcome = null;
let computerTimer = null;

function buildBoard() {
  const paths = [];
  const fragment = document.createDocumentFragment();
  for (let row = 0; row < SIZE; row++) {
    const line = row + .5;
    paths.push(`M.5 ${line}H${SIZE - .5}`, `M${line} .5V${SIZE - .5}`);

    const rowElement = document.createElement("div");
    rowElement.className = "board-row";
    rowElement.setAttribute("role", "row");
    for (let column = 0; column < SIZE; column++) {
      const cell = document.createElement("div");
      cell.setAttribute("role", "gridcell");

      const button = document.createElement("button");
      button.type = "button";
      button.className = "intersection";
      button.dataset.index = buttons.length;
      button.tabIndex = buttons.length === activeIndex ? 0 : -1;

      cell.append(button);
      rowElement.append(cell);
      buttons.push(button);
    }
    fragment.append(rowElement);
  }
  document.querySelector("#lattice").setAttribute("d", paths.join(" "));
  grid.append(fragment);
}

function setActive(index) {
  buttons[activeIndex].tabIndex = -1;
  activeIndex = index;
  buttons[activeIndex].tabIndex = 0;
}

function focusCell(index) {
  setActive(index);
  buttons[index].focus();
}

function turnColor() {
  return moves.length % 2 === 0 ? BLACK : WHITE;
}

function isHumanTurn() {
  return settings !== null && outcome === null && turnColor() === settings.humanColor;
}

function canUndo() {
  return settings !== null && moves.length > (settings.humanColor === WHITE ? 1 : 0);
}

function setStatus(title, detail, color) {
  turnTitle.textContent = title;
  turnDetail.textContent = detail;
  turnPanel.dataset.stone = STONE_NAMES[color];
}

function render() {
  const last = moves.at(-1);
  const humanTurn = isHumanTurn();
  const winners = new Set(outcome?.line.map(([row, column]) => row * SIZE + column));

  for (let index = 0; index < buttons.length; index++) {
    const row = Math.floor(index / SIZE);
    const column = index % SIZE;
    const color = board[row][column];
    const button = buttons[index];
    button.dataset.stone = STONE_NAMES[color];
    button.setAttribute("aria-label", `第 ${row + 1} 行，第 ${column + 1} 列，${CELL_LABELS[color]}`);
    button.setAttribute("aria-disabled", String(!humanTurn || color !== EMPTY));
    button.toggleAttribute("data-last", last?.row === row && last.column === column);
    button.toggleAttribute("data-winning", winners.has(index));
  }

  moveCount.textContent = `落子 ${moves.length} 手`;
  undoButton.disabled = !canUndo();
  if (!settings) {
    setStatus("准备开局", "选好设置后即可开始对弈。", EMPTY);
  } else if (outcome?.winner === EMPTY) {
    setStatus("和棋", "棋盘已满，双方均未连成五子。", EMPTY);
  } else if (outcome) {
    const { winner, line } = outcome;
    const detail = line.length > 0 ? `${CELL_LABELS[winner]}率先连成五子。` : "黑棋已无合法落点。";
    setStatus(winner === settings.humanColor ? "你赢了" : "电脑获胜", detail, winner);
  } else if (humanTurn) {
    setStatus("轮到你落子", "请选择空白交叉点。", settings.humanColor);
  } else {
    const color = turnColor();
    setStatus("电脑正在思考", `请稍等，电脑将落下${CELL_LABELS[color]}。`, color);
  }
}

function showGameOptions() {
  const { humanColor, forbidden, difficulty } = settings;
  const colors = [humanColor, opponentOf(humanColor)];
  playerSlots.forEach((slot, index) => {
    const color = colors[index];
    slot.querySelector(".player-stone").dataset.stone = STONE_NAMES[color];
    slot.querySelector("small").textContent = `${CELL_LABELS[color]} · ${color === BLACK ? "先手" : "后手"}`;
  });
  document.querySelector("#game-options").textContent =
    `禁手${forbidden ? "开启" : "关闭"} · 电脑难度：${DIFFICULTY_LABELS[difficulty]}`;
  document.querySelector("#win-rule").textContent = forbidden
    ? "黑棋恰好连成五颗、白棋连成五颗或更多即获胜。"
    : "横、竖或斜向连成五颗或更多同色棋子即获胜。";
}

function renderMode() {
  const playing = settings !== null;
  setupForm.hidden = playing;
  playTools.hidden = !playing;
  grid.inert = !playing;
  gameLayout.dataset.mode = playing ? "play" : "setup";
}

function getOutcome(row, column, color) {
  const line = findWinningLine(board, row, column, settings.forbidden);
  if (line.length > 0) return { winner: color, line };
  if (moves.length === SIZE * SIZE) return { winner: EMPTY, line: [] };
  if (settings.forbidden && turnColor() === BLACK && !hasLegalBlackMove(board)) {
    return { winner: WHITE, line: [] };
  }
  return null;
}

function placeStone(row, column, color) {
  board[row][column] = color;
  moves.push({ row, column, color });
  outcome = getOutcome(row, column, color);
  render();
}

function queueComputer() {
  if (outcome || isHumanTurn()) return;

  const color = turnColor();
  computerTimer = window.setTimeout(() => {
    computerTimer = null;
    const move = chooseComputerMove(board, color, settings);
    if (!move) throw new Error("A computer turn has no legal move.");
    placeStone(...move, color);
  }, 240);
}

function stopComputer() {
  window.clearTimeout(computerTimer);
  computerTimer = null;
}

grid.addEventListener("focusin", ({ target }) => {
  if (target instanceof HTMLButtonElement) setActive(Number(target.dataset.index));
});

grid.addEventListener("keydown", (event) => {
  const step = ARROWS.get(event.key);
  if (!step) return;

  event.preventDefault();
  const row = Math.floor(activeIndex / SIZE) + step[0];
  const column = activeIndex % SIZE + step[1];
  if (row >= 0 && row < SIZE && column >= 0 && column < SIZE) {
    focusCell(row * SIZE + column);
  }
});

grid.addEventListener("click", ({ target }) => {
  if (!(target instanceof HTMLButtonElement) || !isHumanTurn()) return;

  const index = Number(target.dataset.index);
  const row = Math.floor(index / SIZE);
  const column = index % SIZE;
  if (board[row][column] !== EMPTY) return;

  setActive(index);
  const color = settings.humanColor;
  if (settings.forbidden && color === BLACK) {
    const reason = findForbiddenMove(board, row, column);
    if (reason) {
      setStatus(`禁手：${FORBIDDEN_LABELS[reason]}`, "请另选一个交叉点。", BLACK);
      return;
    }
  }
  placeStone(row, column, color);
  queueComputer();
});

undoButton.addEventListener("click", () => {
  if (!canUndo()) return;

  stopComputer();
  let undone;
  do {
    undone = moves.pop();
    board[undone.row][undone.column] = EMPTY;
  } while (undone.color !== settings.humanColor);

  outcome = null;
  render();
  focusCell(undone.row * SIZE + undone.column);
});

document.querySelector("#restart").addEventListener("click", () => {
  stopComputer();
  settings = null;
  board = createBoard();
  moves.length = 0;
  outcome = null;
  renderMode();
  render();
  document.querySelector("#start").focus();
});

setupForm.addEventListener("submit", event => {
  event.preventDefault();
  if (settings) return;

  const selected = new FormData(setupForm);
  settings = {
    humanColor: selected.get("color") === "white" ? WHITE : BLACK,
    forbidden: selected.get("forbidden") === "on",
    difficulty: selected.get("difficulty"),
  };
  showGameOptions();
  renderMode();
  render();
  focusCell(CENTER_INDEX);
  queueComputer();
});

buildBoard();
render();
