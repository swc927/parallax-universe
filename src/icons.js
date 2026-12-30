const paths = {
  nav: 'M3 3l18 8-8 2-2 8z',
  orbit: 'M12 4a8 8 0 1 1-8 8 8 8 0 0 1 8-8ZM3 13C-4 25 27 10 21 6q-1-1-3 0',
  ufo: 'M6 10a6 5 0 0 1 12 0 M2 13a10 4 0 1 0 20 0 10 4 0 1 0-20 0M7 13h.3M12 13h.3M17 13h.3M6 19l-1 1m13-1 1 1M12 19v2',
  book: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  cam: 'M3 7h4l2-3h6l2 3h4q1 0 1 2v10H2V9q0-2 1-2M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  max: 'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4.4 2.7Q12 12.3 12 14M12 17h.01',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 16v-5M12 7.5h.01',
  up: 'M6 15l6-6 6 6',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  x: 'M6 6l12 12M18 6 6 18',
  land: 'M12 3v12m-6-6 6 6 6-6M3 17v3h18v-3',
  lift: 'M12 16V3m-6 6 6-6 6 6M3 17v3h18v-3',
  silent: 'M3 9h4l5-5v16l-5-5H3zM17 10l5 5m0-5-5 5',
  sound: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14',
  mouse: 'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0zM12 6v4',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  storm: 'M6 16a5 5 0 0 1 0-10 6 6 0 0 1 11 2 4 4 0 1 1 1 8M13 11l-4 6h5l-3 5',
  tick: 'M4 12l6 6L21 6',
};
export const icon = (n) =>
  '<i><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  paths[n] +
  '"/></svg></i>';
// HUD and hangar share the same three small illustrations, often on the same page.
let seq = 0;
export function badge(i) {
  const id = 'craft' + ++seq;
  const paint = (name) => 'url(#' + id + name + ')';
  const metal = paint('hull'),
    trim = paint('edge'),
    lens = paint('glass');
  const led = (path, pitch = '2 .8') => `
    <g fill="none" stroke-width="4.8">
      <path d="${path}" stroke="#230509" stroke-width="6.4"/>
      <path d="${path}" stroke="#ff0000" filter="${paint('bloom')}"/>
      <path d="${path}" stroke="#ed0808" stroke-dasharray="${pitch}"/>
      <path d="${path}" stroke="#ff8b57" stroke-dasharray="${pitch}" stroke-width="2.9"/>
      <path d="${path}" stroke="#e8080a" stroke-width=".72"/>
    </g>`;
  const rivets = (points) =>
    points
      .map(
        ([x, y]) =>
          `<circle cx="${x}" cy="${y}" r=".82" fill="#b1c6db" stroke="#080d16" stroke-width=".55"/>`,
      )
      .join('');
  const canopy = `<ellipse cx="60" cy="22" rx="24" ry="6.5" fill="#050915" stroke="${trim}" stroke-width="1.4"/>
    <path d="M39 22C42 1 78 1 81 22C74 28 46 28 39 22Z" fill="${lens}" stroke="${trim}" stroke-width=".7"/>
    <path d="M44 15Q52 4 67 9" stroke="#d9f5ff" opacity=".66" fill="none"/>
    <path d="M41 22Q60 29 79 22" stroke="#ff3834" stroke-width="1.3" fill="none" stroke-dasharray="7 1.4"/> `;
  let shape;
  if (i === 0) {
    shape = `<path d="M6 30Q60 19 114 30C113 56 7 56 6 30Z" fill="${metal}" stroke="${trim}"/>
      <path d="M6 30C13 12 107 12 114 30Q60 47 6 30Z" fill="${metal}" stroke="${trim}"/>
      <g stroke="#090e18" stroke-width="1" opacity=".8" fill="none">
        <path d="M14 32L43 21M28 36L48 22M47 38L53 24M73 38L67 24M92 36L72 22M106 32L77 21"/>
        <path d="M22 25C30 36 90 36 98 25"/>
      </g>
      ${canopy}
      ${rivets([
        [21, 30],
        [36, 33],
        [59, 35],
        [83, 33],
        [98, 30],
      ])}
      ${led('M7 31C13 45 107 45 113 31')}
      <path d="M18 41C37 49 83 49 102 41" stroke="${trim}" stroke-width="1.3" fill="none"/>
      <path d="M42 47Q60 51 78 47" stroke="#e72a21" stroke-width="1.3" fill="none"/>`;
  } else if (i === 1) {
    const fin = `<path d="M60 5L5 39L8 44L60 37Z" fill="${metal}" stroke="${trim}" stroke-width="1.2"/>
      <path d="M54 12L14 38L46 30Z" fill="#111724" stroke="#72859b" stroke-width=".5"/>
      <path d="M44 20L17 37" stroke="#ee2a25" stroke-width="1.5"/>
      <path d="M27 36L46 26" stroke="#17202c" stroke-width="4" stroke-dasharray="2 1"/>
      <path d="M9 41L17 32Q23 28 30 33L33 40Z" fill="${trim}"/>
      <rect x="9" y="37" width="24" height="9" rx="3" fill="#0a101b" stroke="${trim}"/>
      ${led('M12 41.5H30')}
      ${rivets([
        [36, 37],
        [39, 36],
        [42, 35],
      ])}`;
    shape = `${fin}<g transform="translate(120 0) scale(-1 1)">${fin}</g>
      <path d="M43 43L52 13L60 5L68 13L77 43Z" fill="${metal}" stroke="${trim}"/>
      <path d="M50 28C49 5 71 5 70 28Z" fill="${lens}" stroke="#869bb4" stroke-width=".7"/>
      <path d="M49 30H71M48 33H72M47 36H73" stroke="${trim}" stroke-width="1.8"/>
      <rect x="43" y="38" width="34" height="11" rx="4.5" fill="#0a0c13" stroke="${trim}"/>
      ${led('M47 43.5H73', '2.2 .83')}`;
  } else {
    shape = `<ellipse cx="60" cy="28" rx="49" ry="18.5" stroke="${trim}" stroke-width="12" fill="none"/>
      <ellipse cx="60" cy="29" rx="49" ry="18.5" stroke="${metal}" stroke-width="9.5" fill="none"/>
      <path d="M19 24Q60 5 101 24" fill="none" stroke="#ff3823" stroke-width="2" stroke-dasharray="5 1.2"/>
      <path d="M16 24L60 29L104 24M60 27V42" stroke="${trim}" stroke-width="4" fill="none"/>
      <ellipse cx="60" cy="26" rx="18" ry="12" fill="${lens}" stroke="${trim}" stroke-width="1.6"/>
      <path d="M44 22Q60 29 76 22M44 31Q60 38 76 31" fill="none" stroke="${trim}" stroke-width="1.4"/>
      <ellipse cx="60" cy="15" rx="7" ry="2" fill="#ff432a" stroke="#ff977a"/>
      ${led('M42 26Q60 33 78 26')}
      <path d="M6 28C9 54 111 54 114 28" fill="none" stroke="${trim}" stroke-width="3"/>
      ${led('M6 31C9 57 111 57 114 31')}
      ${rivets([
        [18, 37],
        [37, 43],
        [60, 45],
        [83, 43],
        [102, 37],
      ])}`;
  }
  return `<svg viewBox="0 0 120 56" aria-hidden="true" style="filter:drop-shadow(0 2px 4px #e4101228)">
    <defs>
      <linearGradient id="${id}hull" x1="0%" y1="0%" x2="80%" y2="65%">
        <stop stop-color="#344054"/><stop offset=".26" stop-color="#93b0c9"/>
        <stop offset=".43" stop-color="#485565"/><stop offset=".73" stop-color="#1a202e"/><stop offset="1" stop-color="#323949"/>
      </linearGradient>
      <linearGradient id="${id}edge">
        <stop stop-color="#c4e2f4"/><stop offset=".18" stop-color="#51667e"/>
        <stop offset=".34" stop-color="#d1ebff"/><stop offset=".65" stop-color="#384960"/><stop offset=".88" stop-color="#94a7bb"/><stop offset="1" stop-color="#394156"/>
      </linearGradient>
      <radialGradient id="${id}glass" cx="32%" cy="10%" r="88%">
        <stop stop-color="#a5cbeb"/><stop offset=".33" stop-color="#354967"/>
        <stop offset=".68" stop-color="#101925"/><stop offset=".87" stop-color="#040814"/><stop offset="1" stop-color="#48111b"/>
      </radialGradient>
      <filter id="${id}bloom" x="-50%" y="-80%" width="200%" height="260%" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
        <feGaussianBlur stdDeviation="2.5"/>
      </filter>
    </defs>
    <g stroke-linejoin="round">${shape}</g>
  </svg>`;
}
