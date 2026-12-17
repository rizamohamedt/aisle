import { conflict, initial, moves } from './engine.js';

// Manhattan distance breaks ties within a BFS layer. Equal distances keep
// the engine's direction order without reordering its shared edge lists.
function choices(level, cell, t, goal) {
  const w = level.width;
  const distance = to => Math.abs(to % w - goal % w) + Math.abs(Math.floor(to / w) - Math.floor(goal / w));
  return moves(level, cell, t, goal).slice().sort(([, a], [, b]) => distance(a) - distance(b));
}

// Before the final change, revisiting a position at a later tick can help.
// Afterwards each position needs only its earliest arrival.
function shortest(size, start, goal, cutoff, neighbors) {
  const parents = [new Int32Array(size).fill(-1)];
  parents[0][start] = start;
  let frontier = [start];
  for (let depth = 0; frontier.length; depth++) {
    if (frontier.includes(goal)) {
      const path = [goal];
      for (let i = depth; i > 0; i--) {
        path.push(parents[Math.min(i, cutoff)][path.at(-1)]);
      }
      return path.reverse();
    }

    const layer = Math.min(depth + 1, cutoff);
    const previous = parents[layer] ??= new Int32Array(size).fill(-1);
    const next = [];
    for (const from of frontier) {
      for (const to of neighbors(from, depth)) {
        if (previous[to] !== -1) continue;
        previous[to] = from;
        next.push(to);
      }
    }
    frontier = next;
  }
  return null;
}

function actions(level, t, a, b) {
  function command(path, i, goal) {
    if (i + 1 >= path.length) return '.';
    return moves(level, path[i], t + i, goal).find(([, to]) => to === path[i + 1])[0];
  }
  return Array.from({ length: Math.max(a.length, b.length) - 1 }, (_, i) =>
    command(a, i, level.goalA) + command(b, i, level.goalB));
}

export function solve(level, start = initial(level)) {
  const n = level.width * level.height;
  const pair = (a, b) => a * n + b;
  const cellA = id => Math.floor(id / n);
  const cellB = id => id % n;
  const cutoff = Math.max(0, level.until - start.t);
  const cacheA = [], cacheB = [];

  function neighbors(id, depth) {
    const a = cellA(id), b = cellB(id);
    const offset = Math.min(depth, cutoff) * n;
    const choicesA = cacheA[offset + a] ??= choices(level, a, start.t + depth, level.goalA);
    const choicesB = cacheB[offset + b] ??= choices(level, b, start.t + depth, level.goalB);
    const next = [];
    for (const [, toA] of choicesA) {
      for (const [, toB] of choicesB) {
        if (!conflict(a, b, toA, toB)) next.push(pair(toA, toB));
      }
    }
    return next;
  }

  const path = shortest(n * n, pair(start.a, start.b), pair(level.goalA, level.goalB), cutoff, neighbors);
  return path && actions(level, start.t, path.map(cellA), path.map(cellB));
}

export function priority(level, start = initial(level)) {
  function solo(origin, goal, reserved = []) {
    const lastVisit = reserved.lastIndexOf(goal);
    if (origin === goal && lastVisit !== -1) return null;
    const occupied = i => reserved[Math.min(i, reserved.length - 1)];
    const cutoff = Math.max(0, level.until - start.t, reserved.length - 1);

    return shortest(level.width * level.height, origin, goal, cutoff, (cell, depth) => {
      const next = [];
      for (const [, to] of choices(level, cell, start.t + depth, goal)) {
        // Parking is irreversible. The leader must already have cleared this goal.
        if (to === goal && depth + 1 <= lastVisit) continue;
        if (reserved.length && conflict(cell, occupied(depth), to, occupied(depth + 1))) continue;
        next.push(to);
      }
      return next;
    });
  }

  const a = solo(start.a, level.goalA);
  const b = solo(start.b, level.goalB);
  if (!a || !b) return null;
  const afterA = solo(start.b, level.goalB, a);
  const afterB = solo(start.a, level.goalA, b);
  if (afterA && (!afterB || Math.max(a.length, afterA.length) <= Math.max(afterB.length, b.length))) {
    return actions(level, start.t, a, afterA);
  }
  return afterB && actions(level, start.t, afterB, b);
}
