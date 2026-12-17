import { levels } from './levels.js';
import { parse, replay } from './engine.js';
import { solve, priority } from './solve.js';
import { boardSize, floor, closureArt, point } from './art.js';

const el = id => document.getElementById(id);
const fmt = n => String(n).padStart(2, '0');
const cases = levels.map(raw => {
  const level = parse(raw);
  return { level, exact: solve(level), baseline: priority(level) };
});
let index, tick, end, interval, traces;

function coordinates(level, path, robot) {
  return path.map(state => {
    const [x, y] = point(level, state[robot]);
    return [x, y + (robot === 'a' ? -6 : 6)].join(',');
  }).join(' ');
}

function trace(id, level, plan) {
  const svg = el(id);
  const [w,h] = boardSize(level);
  svg.setAttribute('viewBox', '-12 -12 ' + w + ' ' + h);
  // Each board references its own copies of the artwork.
  const local = markup => markup.replaceAll('id="', 'id="' + id + '-')
    .replaceAll('href="#', 'href="#' + id + '-').replaceAll('url(#', 'url(#' + id + '-');
  const states = plan ? replay(level, plan) : [];
  const routes = ['a', 'b'].map(key => {
    const line = coordinates(level, states, key);
    return `<polyline points="${line}" fill="none" stroke="${key === 'a' ? '#e44d12' : '#007670'}"
      stroke-width="5" stroke-dasharray="5 8" stroke-linecap="round" stroke-linejoin="round" opacity=".65"/>`;
  });
  svg.innerHTML = local(floor(level) + routes.join('') +
    '<g id="gate"></g><use id="a" class="bot" href="#unit-A"/><use id="b" class="bot" href="#unit-B"/>');
  return t => {
    const state = states[Math.min(t, states.length - 1)] ?? { a: level.a, b: level.b };
    const describe = key => [state[key] % level.width + 1, Math.floor(state[key] / level.width) + 1].join(', ');
    svg.setAttribute('aria-label', (plan ? 'Tick ' + t : 'No plan. Initial positions') +
      '. A at (' + describe('a') + '), B at (' + describe('b') + ').');
    el(id + '-gate').innerHTML = local(closureArt(level, t));
    for (const r of ['a', 'b']) {
      const [x, y] = point(level, state[r]);
      el(id + '-' + r).style.transform = 'translate(' + x + 'px,' + y + 'px)';
    }
  };
}

function draw(t) {
  tick = t;
  el('time').value = t;
  el('timeLabel').value = 'Tick ' + fmt(t) + ' / ' + fmt(end);
  el('back').disabled = !t;
  el('forward').disabled = t === end;
  el('run').textContent = interval ? 'Ⅱ Pause' : t === end ? '↻ Replay' : '▶ Run';
  for (const render of traces) render(t);
}

function stop() {
  clearInterval(interval);
  interval = null;
}

function show(other, custom = false) {
  stop();
  const { level, exact } = cases[index];
  end = Math.max(exact.length, other?.length ?? 0);
  el('time').max = end;
  el('exact').textContent = exact.length + ' ticks';
  el('other').textContent = other ? other.length + ' ticks' : 'No plan';
  el('other').classList.toggle('penalty', other?.length !== exact.length);
  el('competitor').textContent = custom ? 'Your plan' : 'Priority planning';
  const gap = other && other.length - exact.length;
  const who = custom ? 'Your plan' : 'Priority planning';
  el('insight').textContent = !other
    ? 'Neither priority order finds a route. Planning both robots together clears the floor in ' + exact.length + ' ticks.'
    : gap ? who + ' takes ' + gap + ' extra ' + (gap === 1 ? 'tick' : 'ticks') + '. Compare both routes on the same clock.'
    : who + ' matches the shortest possible time. Both robots reach their docks in ' + exact.length + ' ticks.';
  const gates = (levels[index].closures ?? []).map(g => 'Gate (' + (g.x+1) + ', ' + (g.y+1) + ') closed on ticks ' + g.from + '–' + g.to);
  el('notes').textContent = gates.join(' · ') || 'Dotted lines show the full routes. Robots move simultaneously.';
  el('custom').textContent = custom ? 'Restore priority plan' : 'Test your plan ↗';
  el('custom').onclick = custom ? () => show(cases[index].baseline) : () => {
    el('problem').textContent = '';
    el('input').showModal();
  };
  traces = [trace('left', level, exact), trace('right', level, other)];
  draw(0);
}

function openCase() {
  index = cases.findIndex(c => c.level.id === location.hash.slice(1));
  if (index < 0) index = cases.findIndex(c => c.level.id === 'short-cut');
  const { level, baseline } = cases[index];
  el('manual').href = './lab.html#' + level.id;
  el('number').textContent = 'Routing benchmark  /  ' + fmt(index + 1);
  el('caseName').textContent = level.name;
  el('levels').selectedIndex = index;
  el('customTitle').textContent = 'Test a plan · ' + level.name;
  el('commands').value = '';
  Array.from(el('results').rows).forEach((row,i) => row.classList.toggle('selected', index === i));
  show(baseline);
}

function go(i) {
  const id = cases[(i + cases.length) % cases.length].level.id;
  if (location.hash === '#' + id) openCase();
  else location.hash = id;
}

cases.forEach(({ level, exact, baseline }, i) => {
  const name = fmt(i+1) + '   ' + level.name;
  el('levels').add(new Option(name, level.id));
  const row = el('results').insertRow();
  const button = document.createElement('button');
  button.textContent = name;
  button.onclick = () => {
    go(i);
    el('caseName').scrollIntoView({ block: 'center' });
  };
  row.insertCell().append(button);
  row.insertCell().textContent = exact.length;
  row.insertCell().textContent = baseline ? baseline.length : 'No plan';
  const gap = row.insertCell();
  gap.textContent = baseline ? baseline.length - exact.length : '—';
  if (baseline?.length !== exact.length) gap.className = 'penalty';
});

el('prev').onclick = () => go(index-1);
el('next').onclick = () => go(index+1);
el('levels').onchange = e => go(e.target.selectedIndex);
el('back').onclick = () => { stop(); draw(tick-1); };
el('forward').onclick = () => { stop(); draw(tick+1); };
el('time').oninput = e => { stop(); draw(e.target.valueAsNumber); };
el('run').onclick = () => {
  if (interval) { stop(); draw(tick); return; }
  if (tick === end) draw(0);
  interval = setInterval(() => {
    if (tick+1 === end) stop();
    draw(tick+1);
  }, 550);
  draw(tick);
};
el('cancel').onclick = () => el('input').close();
el('useOptimal').onclick = () => {
  el('commands').value = cases[index].exact.join(' ');
  el('problem').textContent = '';
};
el('check').onsubmit = e => {
  e.preventDefault();
  const plan = el('commands').value.trim().toUpperCase().split(/\s+/);
  try { replay(cases[index].level, plan); }
  catch (error) { el('problem').textContent = error.message; return; }
  show(plan, true);
  el('input').close();
};
window.addEventListener('hashchange', openCase);
openCase();
