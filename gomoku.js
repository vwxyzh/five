"use strict";

const Gomoku = (() => {
  const SIZE = 15;
  const EMPTY = 0;
  const BLACK = 1;
  const WHITE = 2;
  const WIN_LENGTH = 5;
  const FOUR_LENGTH = WIN_LENGTH - 1;
  const DIRECTIONS = [[0, 1], [1, 0], [1, 1], [1, -1]];
  const WINDOW_SCORES = [0, 0, 2, 12, 70];
  const RUN_SCORES = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 2, 8],
    [0, 18, 100],
    [0, 120, 600],
  ];

  function createBoard() {
    return Array.from({ length: SIZE }, () => Array(SIZE).fill(EMPTY));
  }

  function opponentOf(color) {
    return color === BLACK ? WHITE : BLACK;
  }

  function at(board, row, column) {
    return board[row]?.[column];
  }

  function countRun(board, row, column, dr, dc, color) {
    let distance = 1;
    while (at(board, row + distance * dr, column + distance * dc) === color) {
      distance++;
    }
    return distance - 1;
  }

  function findWinningLine(board, row, column, forbidden = false) {
    const color = at(board, row, column);
    if (color !== BLACK && color !== WHITE) return [];

    for (const [dr, dc] of DIRECTIONS) {
      const before = countRun(board, row, column, -dr, -dc, color);
      const after = countRun(board, row, column, dr, dc, color);
      const length = before + 1 + after;
      if (length === WIN_LENGTH || (length > WIN_LENGTH && (!forbidden || color === WHITE))) {
        return Array.from({ length }, (_, i) => [
          row + (i - before) * dr,
          column + (i - before) * dc,
        ]);
      }
    }
    return [];
  }

  function blackOffsets(board, row, column, dr, dc, start, length) {
    const stones = [];
    for (let step = start; step < start + length; step++) {
      const cell = at(board, row + step * dr, column + step * dc);
      if (cell === BLACK) stones.push(step);
      else if (cell !== EMPTY) return [];
    }
    return stones;
  }

  function hasDoubleFour(board, row, column) {
    let count = 0;
    for (const [dr, dc] of DIRECTIONS) {
      const fours = new Set();
      for (let start = 1 - WIN_LENGTH; start <= 0; start++) {
        const stones = blackOffsets(board, row, column, dr, dc, start, WIN_LENGTH);
        if (stones.length !== FOUR_LENGTH) continue;
        const before = start - 1;
        const after = start + WIN_LENGTH;
        if (at(board, row + before * dr, column + before * dc) === BLACK ||
            at(board, row + after * dr, column + after * dc) === BLACK) continue;

        // An open four has two completions, but both use the same four stones.
        const key = stones.join();
        if (fours.has(key)) continue;
        fours.add(key);
        if (++count === 2) return true;
      }
    }
    return false;
  }

  function hasDoubleThree(board, row, column) {
    const groups = [];
    for (const [dr, dc] of DIRECTIONS) {
      const threes = new Map();
      for (let start = 1 - FOUR_LENGTH; start <= 0; start++) {
        const before = start - 1;
        const after = start + FOUR_LENGTH;
        if (at(board, row + before * dr, column + before * dc) !== EMPTY ||
            at(board, row + after * dr, column + after * dc) !== EMPTY ||
            at(board, row + (before - 1) * dr, column + (before - 1) * dc) === BLACK ||
            at(board, row + (after + 1) * dr, column + (after + 1) * dc) === BLACK) continue;

        const stones = blackOffsets(board, row, column, dr, dc, start, FOUR_LENGTH);
        if (stones.length !== FOUR_LENGTH - 1) continue;

        let gap = start;
        while (stones.includes(gap)) gap++;
        const key = stones.join();
        if (!threes.has(key)) threes.set(key, []);
        threes.get(key).push([row + gap * dr, column + gap * dc]);
      }
      groups.push(...threes.values());
    }

    if (groups.length < 2) return false;
    let count = 0;
    for (const extensions of groups) {
      // An extension must legally create a straight four, not win or make a forbidden move.
      if (extensions.some(([r, c]) => inspectBlackMove(board, r, c) === null) && ++count === 2) {
        return true;
      }
    }
    return false;
  }

  function inspectBlackMove(board, row, column) {
    if (at(board, row, column) !== EMPTY) {
      throw new RangeError("A black move must be checked at an empty intersection.");
    }

    board[row][column] = BLACK;
    try {
      let overline = false;
      for (const [dr, dc] of DIRECTIONS) {
        const length = 1 + countRun(board, row, column, -dr, -dc, BLACK)
          + countRun(board, row, column, dr, dc, BLACK);
        if (length === WIN_LENGTH) return "five";
        if (length > WIN_LENGTH) overline = true;
      }
      if (overline) return "overline";
      if (hasDoubleFour(board, row, column)) return "double-four";
      if (hasDoubleThree(board, row, column)) return "double-three";
      return null;
    } finally {
      board[row][column] = EMPTY;
    }
  }

  function findForbiddenMove(board, row, column) {
    const result = inspectBlackMove(board, row, column);
    return result === "five" ? null : result;
  }

  function hasLegalBlackMove(board) {
    return board.some((line, row) => line.some((cell, column) =>
      cell === EMPTY && findForbiddenMove(board, row, column) === null
    ));
  }

  // An unblocked five-cell window can also value runs with one or more gaps.
  function bestWindow(board, row, column, dr, dc, color) {
    let best = 0;
    for (let start = 1 - WIN_LENGTH; start <= 0; start++) {
      let stones = 1;
      for (let step = start; step < start + WIN_LENGTH; step++) {
        if (step === 0) continue;
        const cell = at(board, row + step * dr, column + step * dc);
        if (cell === color) {
          stones++;
        } else if (cell !== EMPTY) {
          stones = 0;
          break;
        }
      }
      best = Math.max(best, WINDOW_SCORES[stones]);
    }
    return best;
  }

  function evaluateMove(board, row, column, color) {
    let score = 0;
    for (const [dr, dc] of DIRECTIONS) {
      const before = countRun(board, row, column, -dr, -dc, color);
      const after = countRun(board, row, column, dr, dc, color);
      const length = before + 1 + after;
      if (length >= WIN_LENGTH) return Infinity;

      const window = bestWindow(board, row, column, dr, dc, color);
      if (window === 0) continue;

      const openBefore = at(board, row - (before + 1) * dr, column - (before + 1) * dc) === EMPTY;
      const openAfter = at(board, row + (after + 1) * dr, column + (after + 1) * dc) === EMPTY;
      const openEnds = Number(openBefore) + Number(openAfter);
      score += window + RUN_SCORES[length][openEnds];
    }
    return score;
  }

  function legalScore(board, row, column, color, forbidden) {
    if (forbidden && color === BLACK && findForbiddenMove(board, row, column)) return null;
    return evaluateMove(board, row, column, color);
  }

  function rankMoves(board, color, forbidden, easy = false) {
    const moves = [];
    const opponent = opponentOf(color);
    const center = (SIZE - 1) / 2;

    for (let row = 0; row < SIZE; row++) {
      for (let column = 0; column < SIZE; column++) {
        if (board[row][column] !== EMPTY) continue;

        const attack = legalScore(board, row, column, color, forbidden);
        if (attack === null) continue;

        const defense = legalScore(board, row, column, opponent, forbidden) ?? 0;
        const distance = Math.abs(row - center) + Math.abs(column - center);
        const wins = attack === Infinity;
        const blocks = defense === Infinity;
        const defenseScore = easy ? 2 * Math.min(defense, 120) : blocks ? 0 : 10 * defense;
        const score = (wins ? 0 : 11 * attack) + defenseScore - distance / SIZE;
        moves.push({ row, column, attack, score, wins, blocks: !easy && blocks });
      }
    }
    return moves.sort((a, b) => Number(b.wins) - Number(a.wins) ||
      Number(b.blocks) - Number(a.blocks) || b.score - a.score);
  }

  function scoreAfterReply(board, move, color, forbidden) {
    const { row, column } = move;
    board[row][column] = color;
    try {
      const replies = rankMoves(board, opponentOf(color), forbidden);
      if (replies.length === 0) return board.some(line => line.includes(EMPTY)) ? Infinity : 0;
      if (replies[0].wins) return -Infinity;

      const forced = replies.filter(reply => reply.blocks);
      // The opponent cannot cover two different winning points in one reply.
      if (forced.length > 1) return Infinity;
      if (forced.length === 1) return move.score + 1100 - 4 * forced[0].attack;

      const strongestAttack = Math.max(...replies.map(reply => reply.attack));
      return move.score - 8 * strongestAttack;
    } finally {
      board[row][column] = EMPTY;
    }
  }

  function chooseComputerMove(board, color = WHITE, { forbidden = false, difficulty = "normal" } = {}) {
    const ranked = rankMoves(board, color, forbidden, difficulty === "easy");
    let best = ranked[0];
    if (!best) return null;

    if (difficulty === "hard" && !best.wins) {
      let bestScore = -Infinity;
      for (const move of ranked.slice(0, 10)) {
        if (move.blocks !== best.blocks) break;
        const score = scoreAfterReply(board, move, color, forbidden);
        if (score > bestScore) {
          best = move;
          bestScore = score;
        }
      }
    }
    return [best.row, best.column];
  }

  return {
    SIZE, EMPTY, BLACK, WHITE, createBoard, opponentOf, findWinningLine,
    findForbiddenMove, hasLegalBlackMove, chooseComputerMove,
  };
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = Gomoku;
}
