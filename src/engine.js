// Cells are row-major integers. Events and moves both refer to the arrival tick.
const directions = [
  ['U', 0, -1], ['R', 1, 0], ['D', 0, 1], ['L', -1, 0], ['.', 0, 0],
];

export function parse(raw) {
  const { rows, closures = [], id = 'custom', name = 'Custom layout', hint = '' } = raw ?? {};
  if (![id, name, hint].every(value => typeof value === 'string')) {
    throw new Error('Expected string metadata for id, name and hint');
  }
  if (!Array.isArray(rows) || !rows.length || rows.length > 12 ||
      !rows[0]?.length || rows[0].length > 16 ||
      !rows.every(r => typeof r === 'string' && r.length === rows[0].length && /^[#.ABab]+$/.test(r))) {
    throw new Error('Expected a rectangular grid of # . A B a b (max 16 columns and 12 rows)');
  }
  const width = rows[0].length;
  const height = rows.length;
  const map = rows.join('');
  if (map.replaceAll('#', '').length > 96) throw new Error('At most 96 open cells per layout');
  function locate(char) {
    const pos = map.indexOf(char);
    if (pos === -1 || pos !== map.lastIndexOf(char)) throw new Error('Expected exactly one ' + char);
    return pos;
  }
  const a = locate('A'), b = locate('B'), goalA = locate('a'), goalB = locate('b');
  const edges = Array.from(map, (char, i) => {
    if (char === '#') return [];
    const neighbors = [];
    for (const [action, dx, dy] of directions) {
      const x = i % width + dx, next = i + dx + dy * width;
      if (x >= 0 && x < width && next >= 0 && next < map.length && map[next] !== '#') {
        neighbors.push([action, next]);
      }
    }
    return neighbors;
  });
  if (!Array.isArray(closures)) throw new Error('Expected an array of closures');
  const blocks = [];
  let until = 0;
  for (const entry of closures) {
    const { x, y, from, to } = entry ?? {};
    const cell = y * width + x;
    if (![x, y, from, to].every(Number.isInteger) || x < 0 || x >= width ||
        y < 0 || y >= height || map[cell] !== '.' || from < 1 || to < from || to > 32) {
      throw new Error('A closure must be on a . cell with integer ticks 1 <= from <= to <= 32');
    }
    for (let t = from; t <= to; t++) (blocks[t] ??= new Set()).add(cell);
    until = Math.max(until, to);
  }
  return { id, name, hint, rows: [...rows], width, height, a, b, goalA, goalB, edges, blocks, until };
}

export function initial(level) {
  return { a: level.a, b: level.b, t: 0 };
}

export function done(level, state) {
  return state.a === level.goalA && state.b === level.goalB;
}

export function moves(level, cell, t, goal) {
  if (cell === goal) return [['.', goal]];
  const blocked = level.blocks[t + 1];
  const choices = level.edges[cell];
  return blocked ? choices.filter(([, to]) => !blocked.has(to)) : choices;
}

export function conflict(a, b, nextA, nextB) {
  return nextA === nextB || (nextA === b && nextB === a);
}

function destination(level, robot, from, goal, t, key) {
  const match = moves(level, from, t, goal).find(([dir]) => dir === key);
  if (match) return match[1];
  if (from === goal) throw new Error(robot + ' is already parked. Choose wait.');
  const reason = level.edges[from].some(([dir]) => dir === key)
    ? ' cannot occupy a closed tile.' : ' cannot move through a rack or boundary.';
  throw new Error(robot + reason);
}

export function step(level, state, action) {
  if (done(level, state)) throw new Error('Both robots are already parked.');
  if (typeof action !== 'string' || !/^[URDL.]{2}$/.test(action)) {
    throw new Error('Expected two moves from U R D L .');
  }
  const { a, b, t } = state;
  const nextA = destination(level, 'A', a, level.goalA, t, action[0]);
  const nextB = destination(level, 'B', b, level.goalB, t, action[1]);
  if (conflict(a, b, nextA, nextB)) {
    throw new Error(nextA === nextB ? 'Both robots need the same tile.' : 'Robots cannot swap places head-on.');
  }
  return { a: nextA, b: nextB, t: t + 1 };
}

export function replay(level, plan) {
  if (!Array.isArray(plan)) throw new Error('Expected an array of paired moves');
  const states = [initial(level)];
  for (const action of plan) {
    try {
      states.push(step(level, states.at(-1), action));
    } catch (error) {
      throw new Error('Tick ' + states.length + ': ' + error.message, { cause: error });
    }
  }
  if (!done(level, states.at(-1))) throw new Error('Incomplete plan. Both robots must reach their docks.');
  return states;
}
