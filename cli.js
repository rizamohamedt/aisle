#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { parseArgs } from 'node:util';
import { parse, replay } from './src/engine.js';
import { levels } from './src/levels.js';
import { score } from './src/score.js';
import { priority, solve } from './src/solve.js';

const help = `Aisle · two-robot route planner

  aisle list [--json]
  aisle solve <id|path.json> [--priority] [--json]
  aisle check <id|path.json> "<plan>" [--json]
  aisle bench [--json]
  aisle cases
  aisle score [file.json|-] [--json]

Each tick is a pair of moves for A and B, e.g. "RL U. .R".
Use U R D L to move or . to wait. Solve prints a shortest plan by
default. --priority uses the prioritized planner. Bench compares both.

Cases prints the bundled maps as JSON. Score reads a JSON object mapping
case IDs to arrays of moves or null. Omit the file or use - for stdin.

Exit codes    0 success    1 unsolved or invalid plan    2 usage or input error`;

const args = process.argv.slice(2);
const json = args.includes('--json');

function fail(message, code) {
  console.error(json ? JSON.stringify({ error: message }) : `aisle: ${message}`);
  process.exitCode = code;
}

function load(key) {
  const bundled = levels.find(level => level.id === key);
  if (bundled) return parse(bundled);
  if (!key.endsWith('.json')) throw new Error(`Unknown level "${key}". Run aisle list for IDs.`);
  const raw = JSON.parse(readFileSync(key, 'utf8'));
  return parse({ id: basename(key, '.json'), ...raw });
}

function table(rows) {
  if (json) return console.log(JSON.stringify(rows));
  const keys = Object.keys(rows[0]);
  const lines = [
    keys.map(key => key.toUpperCase()),
    ...rows.map(row => keys.map(key => row[key] ?? (key === 'priority' ? 'no route' : '—'))),
  ];
  const widths = keys.map((_, i) => Math.max(...lines.map(line => String(line[i]).length)));
  for (const line of lines) {
    console.log(line.map((cell, i) => String(cell).padEnd(widths[i])).join('  ').trimEnd());
  }
}

function benchmark(raw) {
  const level = parse(raw);
  const optimal = solve(level)?.length ?? null;
  const ticks = priority(level)?.length ?? null;
  const gap = ticks === null || optimal === null ? null : ticks - optimal;
  return { id: raw.id, optimal, priority: ticks, gap };
}

function scoreFile(path = '-') {
  const input = readFileSync(path === '-' ? 0 : path, 'utf8');
  const { summary, cases } = score(JSON.parse(input));
  const { solved, total, optimal, extra } = summary;
  if (solved < total) process.exitCode = 1;
  if (json) return console.log(JSON.stringify({ summary, cases }));
  table(cases.map(row => ({ ...row, reason: row.reason ?? '' })));
  console.log(`\nSolved ${solved}/${total}  Optimal ${optimal}/${total}  Extra ticks on solved cases ${extra}`);
}

function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      json: { type: 'boolean' },
      priority: { type: 'boolean' },
    },
  });
  if (values.help || !args.length) return console.log(help);

  const [command, key, input] = positionals;
  const arity = { list: 1, solve: 2, check: 3, bench: 1, cases: 1, score: key === undefined ? 1 : 2 };
  if (positionals.length !== arity[command]) return fail('Invalid command or arguments. Run aisle --help.', 2);
  if (values.priority && command !== 'solve') return fail('--priority only applies to solve.', 2);
  if (command === 'list') return table(levels.map(({ id, name, hint }) => ({ id, name, hint })));
  if (command === 'cases') {
    return console.log(JSON.stringify(levels.map(({ id, rows, closures = [] }) => ({ id, rows, closures }))));
  }
  if (command === 'score') return scoreFile(key);
  if (command === 'bench') return table(levels.map(benchmark));

  const level = load(key);
  const { id } = level;
  if (command === 'solve') {
    const solver = values.priority ? 'priority' : 'exact';
    const plan = (values.priority ? priority : solve)(level);
    if (!plan && !json) return fail(`${solver} found no route for ${id}.`, 1);
    if (!plan) process.exitCode = 1;
    return console.log(json
      ? JSON.stringify({ id, solver, ticks: plan?.length ?? null, plan })
      : plan.join(' '));
  }

  const plan = input.trim().split(/\s+/).filter(Boolean);
  try {
    replay(level, plan);
  } catch (error) {
    return fail(error.message, 1);
  }
  const ticks = plan.length;
  const optimal = solve(level).length;
  const extra = ticks - optimal;
  console.log(json
    ? JSON.stringify({ id, ticks, optimal, extra })
    : `${id}  ${ticks} ticks  optimal ${optimal}  extra ${extra}`);
}

try {
  main();
} catch (error) {
  fail(error.message, 2);
}
