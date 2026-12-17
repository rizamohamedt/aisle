// node examples/search.js [seed] > counterexample.json
import { parse, replay } from '../src/engine.js';
import { priority, solve } from '../src/solve.js';

const input = process.argv[2] ?? '42';
const seed = Number(input);
if (process.argv.length > 3 || !/^\d+$/.test(input) || seed > 0xffffffff) {
  console.error('Usage: node examples/search.js [seed] (integer from 0 to 4294967295)');
  process.exit(2);
}

// A 32-bit linear congruential generator keeps the sequence reproducible.
let state = seed;
function random() {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  return state / 2 ** 32;
}

function layout(attempt) {
  const width = 7, height = 5;
  const cells = Array.from({ length: width * height }, () => random() < 0.32 ? '#' : '.');
  const positions = cells.map((_, i) => i);
  for (const marker of 'ABab') {
    const index = Math.floor(random() * positions.length);
    const [cell] = positions.splice(index, 1);
    cells[cell] = marker;
  }
  const rows = Array.from({ length: height }, (_, y) =>
    cells.slice(y * width, (y + 1) * width).join(''));
  return { id: `seed-${seed}-try-${attempt}`, rows };
}

function search() {
  for (let attempt = 1; attempt <= 1000; attempt++) {
    const raw = layout(attempt);
    const level = parse(raw);
    const exact = solve(level);
    if (!exact) continue;
    replay(level, exact);
    const baseline = priority(level);
    if (baseline) replay(level, baseline);
    if (!baseline || baseline.length > exact.length) return raw;
  }
}

const hit = search();
if (hit) {
  console.log(JSON.stringify(hit, null, 2));
} else {
  console.error(`No counterexample in 1000 layouts for seed ${seed}.`);
  process.exitCode = 1;
}
