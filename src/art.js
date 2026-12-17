// Shared vector artwork for the browser and the replay in the README.
const W = 88, H = 76;
const paint = {
  A: ['#ef5823', '#b6320d', '#ffd8c1'],
  B: ['#008783', '#025251', '#bcece4'],
};

export function point(level, cell) {
  return [(cell % level.width + .5) * W, (Math.floor(cell / level.width) + .5) * H];
}

export function position(level, cell) {
  return point(level, cell).join(' ');
}

function crate() {
  return `<g id="crate" stroke-linejoin="round">
    <rect x="-39" y="-27" width="80" height="64" rx="4" fill="#222b2d" opacity=".16"/>
    <rect x="-39" y="-29" width="78" height="63" rx="3" fill="#344047"/>
    <rect x="-37" y="-27" width="74" height="57" rx="2" fill="#748185"/>
    <path d="M-33 -25H33V31H-33Z" fill="#b4814d"/>
    <path d="M-33 18H33V29H-33Z" fill="#bd8957"/>
    <rect x="-33" y="-34" width="66" height="53" rx="2" fill="#e7b77c" stroke="#a17449" stroke-width="1.3"/>
    <path d="M-32 -33H32V-30H-32Z" fill="#f7d59e"/>
    <path d="M-32 -9H32M-32 -6H32" stroke="#ca945c" stroke-width="1.5"/>
    <path d="M-6 -34H6V19H-6Z" fill="#f8d9a3"/>
    <path d="M-6 19H6V31H-6Z" fill="#d4a46c"/>
    <rect x="10" y="-28" width="17" height="11" rx="1" fill="#fff7da"/>
    <path d="M13 -26v6m2 -6v6m3 -6v6m1 -6v6m3 -6v6m2 -6v6" stroke="#634b33" stroke-width="1"/>
    <path d="M-24 11V2m-3 3 3 -3 3 3m5 6V2m-3 3 3 -3 3 3" fill="none" stroke="#916332" stroke-width="1.6"/>
    <path d="M-37 28H37" stroke="#5c6768" stroke-width="4"/>
    <path d="M-36 27H36" stroke="#a3aeae" stroke-width="1.3"/>
  </g>`;
}

function unit(id) {
  const [fill, side, light] = paint[id];
  return `<g id="unit-${id}">
    <ellipse cx="2" cy="21" rx="34" ry="12" fill="#253334" opacity=".22"/>
    <rect x="-33" y="-17" width="66" height="39" rx="7" fill="#1b292b"/>
    <path d="M-31 -8H31V19Q31 29 21 29H-21Q-31 29 -31 19Z" fill="${side}" stroke="#233335" stroke-width="2"/>
    <rect x="-31" y="-29" width="62" height="49" rx="12" fill="${fill}" stroke="#1c3032" stroke-width="2"/>
    <path d="M-25 -23Q-23 -26 -18 -26H18Q22 -26 25 -23" fill="none" stroke="${light}" stroke-width="2" stroke-linecap="round"/>
    <rect x="-21" y="-22" width="42" height="35" rx="7" fill="none" stroke="${side}" stroke-width="1.5"/>
    <rect x="-16" y="17" width="32" height="10" rx="4" fill="#162528"/>
    <path d="M-10 22h4m12 0h4" stroke="#f5fabe" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M-27 -11v11m54 -11v11" stroke="${side}" stroke-width="2.5" stroke-linecap="round"/>
    <text x="0" y="5" text-anchor="middle" font-family="Arial, sans-serif" font-weight="bold" font-size="27" fill="white">${id}</text>
  </g>`;
}

function dock(id) {
  const [fill, side, light] = paint[id];
  return `<g id="dock-${id}">
    <rect x="-39" y="-33" width="78" height="66" rx="4" fill="${light}"/>
    <rect x="-34" y="-28" width="68" height="56" rx="4" fill="none" stroke="${fill}" stroke-width="2.5" stroke-dasharray="7 4"/>
    <text y="4" text-anchor="middle" font-family="Arial,sans-serif" font-size="25" font-weight="bold" fill="${side}">${id}</text>
    <text y="18" text-anchor="middle" font-family="monospace" font-size="10" font-weight="bold" letter-spacing="1" fill="${side}">DOCK</text>
  </g>`;
}

export function floor(level) {
  const w = level.width * W, h = level.height * H;
  const tiles = [...level.rows.join('')].map((char, i) => {
    const tile = char === '#' ? 'crate' : char === 'a' || char === 'b' ? 'dock-' + char.toUpperCase() : null;
    const art = tile ? `<use href="#${tile}"/>` : '<circle r="2" fill="#b5b9af"/>';
    return `<g transform="translate(${position(level, i)})">
      <rect x="-43.5" y="-37.5" width="87" height="75" rx="2" fill="#ecece4"/>${art}</g>`;
  });
  return `<defs>
    ${crate()}${unit('A')}${unit('B')}${dock('A')}${dock('B')}
    <pattern id="stripes" patternUnits="userSpaceOnUse" width="18" height="18" patternTransform="rotate(38)">
      <path d="M0 0h9v18H0Z" fill="#e8af32"/>
    </pattern>
  </defs>
  <rect x="-8" y="0" width="${w+16}" height="${h+15}" rx="10" fill="#263637"/>
  <rect x="-8" y="-8" width="${w+16}" height="${h+16}" rx="10" fill="#465553"/>
  <rect width="${w}" height="${h}" fill="#b6bbb5"/>
  ${tiles.join('')}
  <path d="M1 -7H65V-2H1Z M${w-65} -7h64v5h-64Z M1 ${h+2}h64v5H1Z M${w-65} ${h+2}h64v5h-64Z" fill="url(#stripes)"/>`;
}

export function boardSize(level) {
  return [level.width * W + 24, level.height * H + 31];
}

export function closureArt(level, tick) {
  let result = '';
  const all = new Set(level.blocks.flatMap(s => [...s]));
  for (const cell of all) {
    const closed = level.blocks[tick]?.has(cell);
    const soon = level.blocks[tick + 1]?.has(cell);
    if (!closed && !soon) continue;
    result += `<g transform="translate(${position(level, cell)})">
      <rect x="-39" y="-33" width="78" height="66" rx="4" fill="${closed ? '#303a3c' : '#fff0c1'}" stroke="#bf7813" stroke-width="3"/>
      <path fill="url(#stripes)" d="M-37 -31H37V-19H-37Z M-37 19H37V31H-37Z"/>
      <text y="5" font-family="monospace" text-anchor="middle" font-weight="bold" font-size="14" fill="${closed ? '#fff' : '#65400c'}">${closed ? 'CLOSED' : 'NEXT'}</text>
    </g>`;
  }
  return result;
}
