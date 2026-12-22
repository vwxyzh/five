"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  EMPTY, BLACK, WHITE, createBoard, findWinningLine, findForbiddenMove, chooseComputerMove,
} = require("./gomoku.js");

function position(black, white = []) {
  const board = createBoard();
  for (const [row, column] of black) board[row][column] = BLACK;
  for (const [row, column] of white) board[row][column] = WHITE;
  return board;
}

test("six in a row wins in every direction through the new stone", () => {
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const board = createBoard();
    const line = Array.from({ length: 6 }, (_, index) => [7 + dr * index, 7 + dc * index]);
    for (const [row, column] of line) board[row][column] = BLACK;

    assert.deepEqual(findWinningLine(board, ...line[2]), line);
    assert.deepEqual(findWinningLine(board, ...line[2], true), []);

    for (const [row, column] of line) board[row][column] = WHITE;
    assert.deepEqual(findWinningLine(board, ...line[2], true), line);
  }
});

test("a gap or an opposing stone interrupts a winning line", () => {
  const board = createBoard();
  for (const column of [0, 1, 2, 4, 5]) board[0][column] = WHITE;
  assert.deepEqual(findWinningLine(board, 0, 2), []);

  board[0][3] = BLACK;
  assert.deepEqual(findWinningLine(board, 0, 4), []);
});

test("the computer takes its own win before blocking the player", () => {
  const board = createBoard();
  for (const column of [0, 1, 2, 3]) {
    board[1][column] = BLACK;
    board[3][column] = WHITE;
  }

  assert.deepEqual(chooseComputerMove(board), [3, 4]);
});

test("the computer blocks a player's immediate win in an interior gap", () => {
  const board = createBoard();
  for (const column of [3, 4, 6, 7]) board[7][column] = BLACK;
  board[6][5] = WHITE;

  assert.deepEqual(chooseComputerMove(board), [7, 5]);
});

test("a black move making an exact five wins even alongside an overline", () => {
  const board = position([[7, 4], [7, 5], [7, 6], [7, 8], [7, 9]]);
  assert.equal(findForbiddenMove(board, 7, 7), "overline");

  for (const row of [5, 6, 8, 9]) board[row][7] = BLACK;
  assert.equal(findForbiddenMove(board, 7, 7), null);
  assert.equal(board[7][7], EMPTY);

  board[7][7] = BLACK;
  assert.deepEqual(findWinningLine(board, 7, 7, true), [[5, 7], [6, 7], [7, 7], [8, 7], [9, 7]]);
});

test("four-four counts different formations, not both ends of a single open four", () => {
  const singleFour = position([[7, 4], [7, 5], [7, 6]]);
  assert.equal(findForbiddenMove(singleFour, 7, 7), null);

  const sameDirection = position([[7, 4], [7, 6], [7, 8], [7, 10]]);
  assert.equal(findForbiddenMove(sameDirection, 7, 7), "double-four");
});

test("three-three includes a gapped three only if it can legally become a straight four", () => {
  const base = [[7, 5], [7, 8], [6, 7], [8, 7]];
  assert.equal(findForbiddenMove(position(base), 7, 7), "double-three");

  const fakeThree = position([...base, [6, 6], [8, 6], [6, 5]]);
  assert.equal(findForbiddenMove(fakeThree, 7, 7), null);
  fakeThree[7][7] = BLACK;
  assert.equal(findForbiddenMove(fakeThree, 7, 6), "double-three");
});

test("the computer respects black's forbidden moves at every difficulty", () => {
  const board = position([[7, 4], [7, 5], [7, 6], [4, 7], [5, 7], [6, 7]]);
  assert.deepEqual(chooseComputerMove(board, BLACK), [7, 7]);
  assert.equal(findForbiddenMove(board, 7, 7), "double-four");
  const initial = board.map(line => line.slice());
  for (const difficulty of ["easy", "normal", "hard"]) {
    const move = chooseComputerMove(board, BLACK, { forbidden: true, difficulty });
    assert.equal(findForbiddenMove(board, ...move), null);
    assert.deepEqual(board, initial);
  }
});

test("normal mode blocks a direct threat while easy mode can choose to attack", () => {
  const board = position([[0, 0], [0, 1], [0, 2], [0, 3]], [[7, 6], [7, 7], [7, 8]]);
  assert.deepEqual(chooseComputerMove(board, WHITE, { difficulty: "normal" }), [0, 4]);
  assert.notDeepEqual(chooseComputerMove(board, WHITE, { difficulty: "easy" }), [0, 4]);
});

test("hard mode sees the two-ended win a reply cannot stop", () => {
  const board = position([[9, 6], [9, 7], [9, 8]], [[5, 9], [7, 9], [8, 9]]);
  assert.deepEqual(chooseComputerMove(board, WHITE, { difficulty: "normal" }), [9, 9]);
  assert.deepEqual(chooseComputerMove(board, WHITE, { difficulty: "hard" }), [6, 9]);
});
