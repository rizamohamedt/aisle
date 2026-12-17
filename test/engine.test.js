import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, initial, step, moves, replay, conflict } from '../src/engine.js';

test('rejects malformed maps and unsafe time horizons', () => {
  for (const rows of [[], ['AB..'], ['ABbaA'], ['AB', 'a.b'], ['Aa?bB'], ['ABab' + '.'.repeat(13)], ['ABab', null]]) {
    assert.throws(() => parse({ rows }));
  }
  for (const closure of [null, { x: 3, y: 0, from: 1, to: 2 }, { x: 5, y: 0, from: 1, to: 2 },
    { x: 1, y: 1, from: 1, to: 33 }, { x: 1, y: 1, from: 2, to: 1 }]) {
    assert.throws(() => parse({ rows: ['ABab', '....'], closures: [closure] }));
  }
});

test('no wrapping at row boundaries, no edge swaps, no shared cells', () => {
  const level = parse({ rows: ['aB', 'Ab'] });
  assert.throws(() => step(level, initial(level), 'LR'), /boundary/);
  assert.throws(() => step(level, initial(level), 'UL'), /same tile/);
  const line = parse({ rows: ['bABa'] });
  assert.throws(() => step(line, initial(line), 'RL'), /head-on/);
  assert.equal(conflict(4, 5, 5, 6), false);
});

test('can follow into a vacated cell and may only wait once docked', () => {
  const level = parse({ rows: ['ABba', '....'] });
  const start = Object.freeze(initial(level));
  const state = step(level, start, 'RR');
  assert.deepEqual(state, { a: 1, b: 2, t: 1 });
  assert.throws(() => step(level, state, 'DD'), /parked/);
  assert.deepEqual(step(level, state, 'D.'), { a: 5, b: 2, t: 2 });
});

test('closure covers arrival through its final tick, including wait', () => {
  const level = parse({ rows: ['A.a', 'B.b'], closures: [{ x: 1, y: 0, from: 2, to: 3 }] });
  const at = step(level, initial(level), 'RR');
  assert.throws(() => step(level, at, '..'), /closed/);
  for (const t of [1, 2]) assert(!moves(level, 0, t, 2).some(([d]) => d === 'R'));
  assert(moves(level, 0, 3, 2).some(([d]) => d === 'R'));
  assert.deepEqual(replay(level, ['RR', 'RR']).at(-1), { a: 2, b: 5, t: 2 });
});

test('replay rejects illegal, trailing and incomplete commands', () => {
  const level = parse({ rows: ['AaBb'] });
  assert.throws(() => replay(level, ['..']), /Incomplete/);
  assert.throws(() => replay(level, ['RR', '..']), /Tick 2/);
  assert.throws(() => replay(level, ['!']), /Tick 1/);
  assert.throws(() => replay(level, ['R.\n']), /Tick 1/);
});
