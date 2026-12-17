import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse } from '../src/engine.js';
import { levels } from '../src/levels.js';
import { solve } from '../src/solve.js';

const cli = fileURLToPath(new URL('../cli.js', import.meta.url));

function run(status, ...args) {
  return runWithInput(status, '', ...args);
}

function runWithInput(status, input, ...args) {
  const result = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', input });
  assert.equal(result.status, status, result.stderr || result.stdout);
  if (status === 0) assert.equal(result.stderr, '');
  return result;
}

function mapFile(t, rows) {
  return jsonFile(t, { rows });
}

function jsonFile(t, value) {
  const dir = mkdtempSync(join(tmpdir(), 'aisle-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'lanes.json');
  writeFileSync(path, JSON.stringify(value));
  return path;
}

test('list and bench report each bundled case in order', () => {
  const list = JSON.parse(run(0, 'list', '--json').stdout);
  assert.deepEqual(list, levels.map(({ id, name, hint }) => ({ id, name, hint })));
  const report = JSON.parse(run(0, 'bench', '--json').stdout);
  assert.deepEqual(report.map(row => row.id), levels.map(level => level.id));
  for (const { optimal, priority, gap } of report) {
    assert.ok(optimal > 0);
    assert.equal(gap, priority === null ? null : priority - optimal);
    if (priority !== null) assert.ok(priority >= optimal);
  }
});

test('plain solve output is a valid check argument', () => {
  const { id } = levels[0];
  const plan = run(0, 'solve', id).stdout.trim();
  const ticks = plan.split(' ').length;
  const score = JSON.parse(run(0, 'check', id, plan, '--json').stdout);
  assert.deepEqual(score, { id, ticks, optimal: ticks, extra: 0 });
});

test('a custom map needs only rows, and check counts avoidable waits', t => {
  const path = mapFile(t, ['A.a', 'B.b']);
  for (const solver of ['exact', 'priority']) {
    const flags = solver === 'priority' ? ['--priority'] : [];
    const result = JSON.parse(run(0, 'solve', path, ...flags, '--json').stdout);
    assert.deepEqual(result, { id: 'lanes', solver, ticks: 2, plan: ['RR', 'RR'] });
  }
  const score = JSON.parse(run(0, 'check', path, '..  RR RR', '--json').stdout);
  assert.deepEqual(score, { id: 'lanes', ticks: 3, optimal: 2, extra: 1 });
  for (const plan of ['RR', 'XX', 'RR RR ..']) {
    const result = run(1, 'check', path, plan, '--json');
    assert.equal(result.stdout, '');
    assert.ok(JSON.parse(result.stderr).error);
  }
});

test('no route has a distinct result from bad input', t => {
  const blocked = mapFile(t, ['ABba']);
  const result = run(1, 'solve', blocked, '--json');
  assert.deepEqual(JSON.parse(result.stdout), { id: 'lanes', solver: 'exact', ticks: null, plan: null });
  const invalid = mapFile(t, ['AAab']);
  assert.ok(JSON.parse(run(2, 'solve', invalid, '--json').stderr).error);
  assert.match(run(2, 'solve', 'unknown-level').stderr, /aisle list/);
  assert.ok(JSON.parse(run(2, 'check', '--json').stderr).error);
  assert.match(run(2, 'list', '--priority').stderr, /--priority/);
  assert.match(run(0, '--help').stdout, /aisle check/);
});

test('cases exports only the inputs planners need', () => {
  const cases = JSON.parse(run(0, 'cases').stdout);
  assert.deepEqual(cases, levels.map(({ id, rows, closures = [] }) => ({ id, rows, closures })));
});

test('score accepts all correct routes, including slower ones, via file or stdin', t => {
  const plans = Object.fromEntries(levels.map(raw => [raw.id, solve(parse(raw))]));
  const total = levels.length;
  const exact = run(0, 'score', jsonFile(t, plans), '--json');
  const { summary, cases } = JSON.parse(exact.stdout);
  assert.deepEqual(summary, { total, solved: total, optimal: total, extra: 0 });
  assert.ok(cases.every(row => row.verdict === 'optimal' && row.gap === 0 && row.reason === null));

  plans['passing-bay'].unshift('..', '..');
  const result = runWithInput(0, JSON.stringify(plans), 'score', '--json');
  const report = JSON.parse(result.stdout);
  assert.deepEqual(report.summary, { total, solved: total, optimal: total - 1, extra: 2 });
  const row = report.cases.find(item => item.id === 'passing-bay');
  assert.equal(row.verdict, 'suboptimal');
  assert.equal(row.ticks, row.optimal + 2);
  assert.equal(row.gap, 2);
});

test('score separates missing, unsolved and invalid entries without rewarding partial routes', () => {
  const [first, second, third] = levels;
  const plans = {
    [first.id]: solve(parse(first)),
    [second.id]: null,
    [third.id]: ['..', '??'],
  };
  const input = JSON.stringify(plans);
  const result = runWithInput(1, input, 'score', '-', '--json');
  const { summary, cases } = JSON.parse(result.stdout);
  assert.deepEqual(summary, { total: levels.length, solved: 1, optimal: 1, extra: 0 });
  assert.deepEqual(cases.slice(0, 4).map(row => row.verdict), ['optimal', 'unsolved', 'invalid', 'missing']);
  assert.equal(cases[2].ticks, 2);
  assert.match(cases[2].reason, /Tick 2/);
  assert.ok(cases.slice(1).every(row => row.gap === null && row.reason));
  const text = runWithInput(1, input, 'score').stdout;
  assert.match(text, /VERDICT +REASON/);
  assert.ok(text.includes(`Solved 1/${levels.length}`));
});

test('score rejects malformed JSON, unknown IDs and unsupported plan shapes', () => {
  for (const input of ['{', 'null', '[]', '{"unknown":[]}', '{"passing-bay":"RL"}']) {
    const result = runWithInput(2, input, 'score', '--json');
    assert.equal(result.stdout, '');
    assert.ok(JSON.parse(result.stderr).error);
  }
});
