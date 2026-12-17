import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initial, parse, replay, step } from '../src/engine.js';
import { priority, solve } from '../src/solve.js';

test('a passing bay needs cooperation when neither solo route leaves time to pass', () => {
  const level = parse({ rows: ['Ab.aB', '##.##'] });
  const plan = solve(level);
  assert.equal(plan.length, 5);
  replay(level, plan);
  assert.equal(priority(level), null);
});

test('head-on swaps and disconnected goals cannot produce plans', () => {
  for (const rows of [['AbaB'], ['A#a', 'B#b']]) {
    const level = parse({ rows });
    assert.equal(solve(level), null);
    assert.equal(priority(level), null);
  }
});

test('the follower delays parking until the leader clears its dock', () => {
  const level = parse({ rows: ['A..ba', '###B#'] });
  const premature = step(level, initial(level), '.U');
  for (const plan of [solve, priority]) {
    assert.deepEqual(plan(level), ['R.', 'R.', 'R.', 'RU']);
    assert.equal(plan(level, premature), null);
  }
});

test('priority picks the shorter B-first plan over a detour around parked A', () => {
  const level = parse({ rows: ['baA.B', '...##'] });
  const plan = priority(level);
  assert.equal(plan.length, 4);
  assert.equal(plan.map(action => action[1]).join(''), 'LLLL');
  replay(level, plan);
});

test('both planners resume on the original clock, including after the last closure', () => {
  const level = parse({
    rows: ['A.a', 'B.b'],
    closures: [0, 1].map(y => ({ x: 1, y, from: 1, to: 3 })),
  });
  const route = ['..', '..', '..', 'RR', 'RR'];
  const states = replay(level, route);
  for (const plan of [solve, priority]) {
    for (const state of states) {
      assert.deepEqual(plan(level, Object.freeze(state)), route.slice(state.t));
    }
  }
});

test('tie breaking favors progress and preserves the original edge order', () => {
  const level = parse({ rows: ['A.a.', '....', 'b..B'] });
  const edges = structuredClone(level.edges);
  for (const plan of [solve, priority]) {
    assert.deepEqual(plan(level), ['RL', 'RL', '.L']);
    assert.deepEqual(level.edges, edges);
  }
});

// Tiny-grid oracle: enumerate all positions reachable at each tick directly
// from the raw map. After closures expire, waiting makes this set monotone.
function minimumTicks({ rows, closures }) {
  const grid = rows.join('');
  const w = rows[0].length;
  const cells = Array.from(grid, (_, i) => i);
  const last = Math.max(0, ...closures.map(c => c.to));
  const key = (a, b) => a * grid.length + b;
  const target = key(grid.indexOf('a'), grid.indexOf('b'));
  let current = new Set([key(grid.indexOf('A'), grid.indexOf('B'))]);
  for (let t = 0; current.size; t++) {
    if (current.has(target)) return t;
    const open = cells.filter(i => grid[i] !== '#' && !closures.some(c =>
      i === c.y * w + c.x && t + 1 >= c.from && t + 1 <= c.to));
    function allowed(from, dock) {
      if (grid[from] === dock) return [from];
      return open.filter(i =>
        Math.abs(i % w - from % w) + Math.abs(Math.floor(i / w) - Math.floor(from / w)) <= 1);
    }
    const next = new Set();
    for (const id of current) {
      const a = Math.floor(id / grid.length), b = id % grid.length;
      for (const x of allowed(a, 'a')) {
        for (const y of allowed(b, 'b')) {
          if (x !== y && !(x === b && y === a)) next.add(key(x, y));
        }
      }
    }
    if (t >= last && next.size === current.size) return null;
    current = next;
  }
  return null;
}

function* layouts(grid = '......', markers = 'ABab') {
  if (!markers) yield grid;
  else for (let i = 0; i < grid.length; i++) {
    if (grid[i] !== '.') continue;
    yield* layouts(grid.slice(0, i) + markers[0] + grid.slice(i + 1), markers.slice(1));
  }
}

test('all 360 placements on a 3×2 grid agree with independent reachability', () => {
  for (const grid of layouts()) {
    const spare = grid.indexOf('.');
    const closure = { x: spare % 3, y: Math.floor(spare / 3), from: 1, to: 2 };
    for (const variant of [grid, grid.replace('.', '#'), grid.replaceAll('.', '#')]) {
      const rows = [variant.slice(0, 3), variant.slice(3)];
      const raw = { rows, closures: variant === grid ? [closure] : [] };
      const level = parse(raw);
      const optimal = minimumTicks(raw);
      const exact = solve(level);
      assert.equal(exact?.length ?? null, optimal, variant);
      if (exact) replay(level, exact);
      const baseline = priority(level);
      if (baseline) {
        assert.ok(optimal !== null && baseline.length >= optimal, variant);
        replay(level, baseline);
      }
    }
  }
});
