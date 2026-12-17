import { levels } from './levels.js';
import { parse, initial, step, done, moves, replay } from './engine.js';
import { solve } from './solve.js';
import { floor, boardSize, point, closureArt } from './art.js';

const el = id => document.getElementById(id);
const fmt = number => String(number).padStart(2, '0');
const labels = { U: 'Up', L: 'Left', '.': 'Wait', R: 'Right', D: 'Down' };
const arrows = { U: '↑', L: '←', '.': 'Wait', R: '→', D: '↓' };
const shortcuts = [
  { w: 'U', a: 'L', s: 'D', d: 'R' },
  { arrowup: 'U', arrowleft: 'L', arrowdown: 'D', arrowright: 'R' },
];

let level, index, optimal, best;
let history, plan, preview, timer;
const queued = ['.', '.'];
const pads = ['A', 'B'].map((id, i) => {
  const pad = document.createElement('div');
  pad.className = 'pad ' + id;
  pad.innerHTML = `<div class="pad-caption">
    <div class="pad-head"><span>${id}</span><strong>Robot ${id}</strong></div>
    <div class="pad-indicator"></div>
    <div class="pad-label">${i ? '← ↑ ↓ →' : 'W A S D'}</div>
    </div><div class="keys" role="group" aria-label="Robot ${id}"></div>`;
  const buttons = Object.keys(labels).map(dir => {
    const b = document.createElement('button');
    b.textContent = arrows[dir];
    b.dataset.dir = dir;
    b.setAttribute('aria-label', id + ' ' + labels[dir].toLowerCase());
    b.onclick = () => select(i, dir);
    pad.querySelector('.keys').append(b);
    return b;
  });
  el('pads').append(pad);
  return { buttons, indicator: pad.querySelector('.pad-indicator') };
});

function message(text, kind = '') {
  el('message').textContent = text;
  el('message').dataset.kind = kind;
}

function select(i, dir) {
  if (preview || done(level, history.at(-1))) return;
  const b = pads[i].buttons.find(button => button.dataset.dir === dir);
  if (b.disabled) return;
  queued[i] = queued[i] === dir ? '.' : dir;
  el('reset').disabled = !plan.length && queued.join('') === '..';
  renderPads(history.at(-1));
  if (el('message').dataset.kind === 'error') message('Press Enter or advance to move both robots.');
}

function renderPads(state) {
  pads.forEach(({ buttons, indicator }, i) => {
    const cell = i ? state.b : state.a;
    const goal = i ? level.goalB : level.goalA;
    const allowed = moves(level, cell, state.t, goal).map(([dir]) => dir);
    const parked = cell === goal;
    const dir = preview ? preview.plan[state.t]?.[i] ?? '.' : queued[i];
    indicator.textContent = parked ? 'Parked' : labels[dir];
    for (const b of buttons) {
      b.disabled = parked || Boolean(preview) || !allowed.includes(b.dataset.dir);
      b.setAttribute('aria-pressed', String(b.dataset.dir === dir));
    }
  });
}

function renderBoard(state) {
  const describe = cell => 'column ' + (cell % level.width + 1) + ', row ' + (Math.floor(cell / level.width) + 1);
  el('board').setAttribute('aria-label', 'Robot A at ' + describe(state.a) + ', dock A at ' + describe(level.goalA)
    + '. Robot B at ' + describe(state.b) + ', dock B at ' + describe(level.goalB) + '.');
  el('closures').innerHTML = closureArt(level, state.t);
  for (const key of ['a', 'b']) {
    const [x, y] = point(level, state[key]);
    el('bot-' + key).style.transform = 'translate(' + x + 'px,' + y + 'px)';
  }
}

function render() {
  const state = preview ? preview.states[preview.t] : history.at(-1);
  const visible = preview ? preview.plan.slice(0, preview.t) : plan;
  const complete = done(level, state);
  renderBoard(state);
  renderPads(state);
  el('tick').textContent = fmt(state.t);
  el('best').textContent = best ? fmt(best) : '—';
  el('mode').textContent = preview ? 'Replay' : complete ? 'Docked' : 'Manual';
  el('turn').textContent = preview ? 'Optimal route' : complete ? 'Both robots docked' : 'Plan the next tick';
  el('undo').disabled = Boolean(preview) || !plan.length;
  el('reset').disabled = !preview && !plan.length && queued.join('') === '..';
  el('hint').disabled = Boolean(preview) || complete;
  el('watch').innerHTML = preview ? 'Back to my plan' : '<span aria-hidden="true">▶</span> Watch optimal';
  el('advance').innerHTML = preview ? (complete ? 'Replay again' : timer ? 'Pause' : 'Resume')
    : complete ? 'Next puzzle →' : 'Advance tick <kbd>↵</kbd>';
  el('copy').disabled = !visible.length;
  el('copy').textContent = 'Copy plan';
  el('log').replaceChildren();
  if (!visible.length) el('log').textContent = 'Each pair records one tick. The first character is A’s command, the second is B’s.';
  for (const pair of visible) {
    const code = document.createElement('code');
    code.textContent = pair;
    el('log').append(code);
  }
  el('log').scrollTop = el('log').scrollHeight;
  if (preview) {
    message(complete ? 'Shortest route complete. Return to your plan to try it yourself.'
      : 'Showing the next moves. Your own plan is on hold.');
  } else if (complete) {
    const gap = state.t - optimal.length;
    message(gap ? 'Finished ' + gap + ' tick' + (gap === 1 ? '' : 's') + ' over optimal. Can you save a move?'
      : 'Perfect. You matched the mathematical minimum.', 'win');
  } else {
    const remaining = solve(level, state);
    if (!remaining) message('No route remains from here. Undo a tick to try another path.', 'error');
    else if (level.blocks[state.t+1]?.has(state.a) || level.blocks[state.t+1]?.has(state.b)) {
      message('Gate closing. Move off the striped tile this tick.', 'error');
    } else if (!state.t) message('Both robots move at once. A robot waits unless you give it a direction.');
    else message('Best possible finish from here is tick ' + (remaining.length + state.t) + '.');
  }
}

function stopWatch() {
  clearInterval(timer);
  timer = null;
}

function reset() {
  stopWatch();
  preview = null;
  queued.fill('.');
  plan = [];
  history = [initial(level)];
  render();
}

function load(i) {
  index = (i + levels.length) % levels.length;
  const raw = levels[index];
  level = parse(raw);
  optimal = solve(level);
  best = null;
  try { best = Number(localStorage.getItem('aisle:1:' + level.id)) || null; } catch {}
  el('number').textContent = 'Puzzle ' + fmt(index+1) + ' / ' + fmt(levels.length);
  el('title').textContent = level.name;
  el('bench').href = './#' + level.id;
  el('levels').selectedIndex = index;
  el('target').textContent = fmt(optimal.length);
  const [w,h] = boardSize(level);
  el('board').setAttribute('viewBox', '-12 -12 ' + w + ' ' + h);
  el('board').innerHTML = floor(level) + '<g id="closures"></g>'
    + '<use id="bot-a" class="bot" href="#unit-A"/><use id="bot-b" class="bot" href="#unit-B"/>';
  el('gates').hidden = !raw.closures?.length;
  el('gates').textContent = (raw.closures ?? []).map(g =>
    'Gate (' + (g.x+1) + ', ' + (g.y+1) + ') closed ' + g.from + '–' + g.to).join('  ·  ');
  reset();
}

function navigate(i) {
  const next = levels[(i + levels.length) % levels.length].id;
  location.hash = next;
}

function loadHash() {
  load(Math.max(0, levels.findIndex(l => l.id === location.hash.slice(1))));
}

function play() {
  stopWatch();
  timer = setInterval(() => {
    preview.t++;
    if (preview.t === preview.plan.length) stopWatch();
    render();
  }, 720);
  render();
}

function watch() {
  if (preview) {
    stopWatch();
    preview = null;
    render();
  } else {
    preview = { plan: optimal, states: replay(level, optimal), t: 0 };
    play();
  }
}

function advance() {
  if (preview) {
    if (timer) { stopWatch(); render(); }
    else {
      if (preview.t === preview.plan.length) preview.t = 0;
      play();
    }
    return;
  }
  if (done(level, history.at(-1))) return navigate(index + 1);
  const pair = queued.join('');
  let next;
  try { next = step(level, history.at(-1), pair); }
  catch (error) { message(error.message, 'error'); return; }
  history.push(next);
  plan.push(pair);
  queued.fill('.');
  if (done(level, next) && (!best || next.t < best)) {
    best = next.t;
    try { localStorage.setItem('aisle:1:' + level.id, String(best)); } catch {}
  }
  render();
}

function undo() {
  if (!plan.length || preview) return;
  plan.pop();
  history.pop();
  queued.fill('.');
  render();
}

el('help').onclick = () => el('rules').showModal();
el('advance').onclick = advance;
el('watch').onclick = watch;
el('undo').onclick = undo;
el('reset').onclick = reset;
el('hint').onclick = () => message(level.hint);
el('prev').onclick = () => navigate(index - 1);
el('next').onclick = () => navigate(index + 1);
el('copy').onclick = async () => {
  const text = (preview ? preview.plan.slice(0, preview.t) : plan).join(' ');
  try {
    await navigator.clipboard.writeText(text);
    el('copy').textContent = 'Copied';
  } catch { message('Select the move log to copy it manually.'); }
};

levels.forEach((level, i) => el('levels').add(new Option(fmt(i + 1) + '   ' + level.name, level.id)));
el('levels').onchange = e => navigate(e.target.selectedIndex);
window.addEventListener('hashchange', loadHash);
document.addEventListener('keydown', e => {
  if (el('rules').open || e.altKey || e.metaKey || e.ctrlKey || e.target === el('levels')) return;
  const key = e.key.toLowerCase();
  if (key === 'enter' && e.target.matches('button:focus-visible, a')) return;
  if (!['enter','z','r'].includes(key) && !shortcuts.some(s => s[key])) return;
  e.preventDefault();
  if (e.repeat) return;
  if (key === 'enter') return advance();
  if (key === 'z') return undo();
  if (key === 'r') return reset();
  shortcuts.forEach((s, i) => { if (s[key]) select(i, s[key]); });
});
loadHash();
