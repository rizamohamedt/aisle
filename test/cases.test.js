import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { levels } from '../src/levels.js';
import { parse, replay, done } from '../src/engine.js';
import { solve, priority } from '../src/solve.js';

test('bundled routes replay to both docks and agree with benchmark results', () => {
  const results = {};
  for (const raw of levels) {
    assert.ok(!Object.hasOwn(results, raw.id));
    const level = parse(raw);
    results[raw.id] = [solve, priority].map(planner => {
      const plan = planner(level);
      if (!plan) return null;
      const last = replay(level, plan).at(-1);
      assert.ok(done(level, last));
      return last.t;
    });
  }
  assert.deepEqual(results, {
    'passing-bay': [8, 8],
    'cross-traffic': [9, 9],
    convoy: [8, 8],
    'split-shift': [14, 14],
    overtake: [8, 8],
    'short-cut': [11, 13],
    'last-call': [11, 11],
    staggered: [14, 14],
    lockstep: [11, null],
    'night-shift': [19, 20],
  });
});

test('the six-cell example has a five-tick certificate', () => {
  const file = new URL('../examples/bay.json', import.meta.url);
  const bay = parse(JSON.parse(readFileSync(file, 'utf8')));
  const witness = ['RL', 'R.', 'DL', 'UL', 'R.'];
  assert.equal(replay(bay, witness).at(-1).t, 5);
  assert.equal(solve(bay).length, 5);
  assert.equal(priority(bay), null);
});

test('seeded search returns reproducible counterexamples', () => {
  const file = fileURLToPath(new URL('../examples/search.js', import.meta.url));
  const search = seed => execFileSync(process.execPath, [file, String(seed)], { encoding: 'utf8' });
  for (const [seed, ticks, baseline] of [[42, 12, null], [13, 9, 12]]) {
    const raw = search(seed);
    assert.equal(search(seed), raw);
    const level = parse(JSON.parse(raw));
    assert.equal(solve(level).length, ticks);
    assert.equal(priority(level)?.length ?? null, baseline);
  }
});
