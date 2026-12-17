// Regenerate the README comparison with node scripts/render.js.
import { writeFileSync } from 'node:fs';
import { parse, replay } from '../src/engine.js';
import { floor, point } from '../src/art.js';
import { solve, priority } from '../src/solve.js';
import { levels } from '../src/levels.js';

const level = parse(levels.find(raw => raw.id === 'short-cut'));
const paths = [solve(level), priority(level)];
const length = Math.max(...paths.map(p => p.length));
const duration = (length + 4) * 0.52;
const base = floor(level);

function robot(states, key) {
  const pose = t => point(level, states[Math.min(t, states.length - 1)][key]).join(' ');
  const frames = [pose(0),pose(0),pose(0)];
  for (let i = 1; i <= length; i++) frames.push(pose(i), pose(i));
  frames.push(...Array(6).fill(pose(length)));
  return `<g transform="translate(${pose(0)})">
    <animateTransform attributeName="transform" type="translate" dur="${duration}s"
      values="${frames.join(';')}" repeatCount="indefinite"/>
    <use href="#unit-${key.toUpperCase()}"/>
  </g>`;
}

function panel(plan, i) {
  const states = replay(level, plan);
  const ink = i ? '#b73d12' : '#006961';
  const traces = ['a', 'b'].map(key => {
    const points = states.map(s => {
      const [x, y] = point(level, s[key]);
      return [x, y + (key === 'a' ? -6 : 6)].join(',');
    });
    return `<polyline points="${points.join(' ')}" stroke="${key === 'a' ? '#e44d12' : '#007670'}"
      opacity=".7" stroke-width="5" stroke-dasharray="5 8" stroke-linecap="round" fill="none"/>`;
  }).join('');
  return `<g transform="translate(${i ? 876 : 40}, 98)">
    <text x="0" y="-36" fill="#202d2b" font-weight="bold" font-size="35">${i ? 'Priority planning' : 'Joint search'}</text>
    <text x="792" y="-36" text-anchor="end" fill="${ink}" font-family="monospace" font-size="28">${plan.length} ticks</text>
    <use href="#deck"/>
    ${traces}
    ${robot(states, 'a')}
    ${robot(states, 'b')}
  </g>`;
}

const image = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1708 596" width="1708" height="596" font-family="Arial,sans-serif">
  <title>Short Cut. Joint planning takes 11 ticks. Priority planning takes 13.</title>
  <rect width="1708" height="596" rx="24" fill="#f4f5ed"/>
  <defs><g id="deck">${base}</g></defs>
  ${paths.map(panel).join('')}
</svg>`;
writeFileSync(new URL('../assets/compare.svg', import.meta.url), image + '\n');
