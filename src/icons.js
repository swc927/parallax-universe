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
// Each instance needs its own gradient IDs when the hangar and HUD are both on screen.
let seq = 0;
export function badge(i) {
  const id = 'craft' + ++seq;
  const alloy = `url(#${id}alloy)`,
    edge = `url(#${id}edge)`,
    glass = `url(#${id}glass)`;
  const light = ['#64d8ff', '#ffaf54', '#b29aff', '#55f3b8', '#619dff', '#ff795f'][i];
  // A soft outer stroke and a white-hot centre keep even a 54 px badge legible.
  function strip(d, pitch, width = 2) {
    return `<g fill="none" stroke="${light}">
      <path d="${d}" stroke="#050b13" stroke-width="${width + 1.6}"/>
      <path d="${d}" stroke-opacity=".22" stroke-width="${width + 2.5}"/>
      <path d="${d}" stroke-dasharray="${pitch}" stroke-width="${width}"/>
      <path d="${d}" stroke-dasharray="${pitch}" stroke="#fff" stroke-opacity=".6" stroke-width=".55"/>
    </g>`;
  }
  function pair(half) {
    return `${half}<g transform="translate(120 0) scale(-1 1)">${half}</g>`;
  }
  let shape;
  if (i === 0) {
    const plates = `<path d="M10 30L38 21M21 33L42 22M36 36L49 24M52 38L55 26" stroke="#0e1520" stroke-width=".7"/>
      <path d="M17 27L25 25M29 32L35 29M42 34L46 30" stroke="#c0d4e6" stroke-width="1.2"/>
      <path d="M19 35L23 36M45 39L48 39" stroke="#d2a765" stroke-width="1.2"/>`;
    shape = `<path d="M6 30C8 59 112 59 114 30Z" fill="#151e2d" stroke="${edge}"/>
      <path d="M17 40C41 52 79 52 103 40" stroke="${edge}" stroke-width="2.2"/>
      <path d="M37 46Q60 54 83 46" stroke="#050a12" stroke-width="2.4" stroke-dasharray="3 1.2"/>
      <path d="M6 30C15 10 105 10 114 30C102 42 18 42 6 30Z" fill="${alloy}" stroke="${edge}" stroke-width="1.1"/>
      ${pair(plates)}
      <ellipse cx="60" cy="23" rx="32" ry="8" fill="#111a26" stroke="${edge}"/>
      <path d="M30 24C38 32 82 32 90 24" stroke="#8898a9" stroke-width="2.2" stroke-dasharray="2 1.6"/>
      <path d="M36 22C39 2 81 2 84 22Q60 32 36 22Z" fill="${glass}" stroke="${edge}"/>
      <path d="M38 17C45 2 75 2 82 17Q60 22 38 17Z" fill="${alloy}" stroke="${edge}"/>
      <path d="M42 17L41 23M52 19L51 26M68 19L69 26M78 17L79 23" stroke="${edge}" stroke-width="1.5"/>
      <path d="M39 22Q60 30 81 22" stroke="${light}" stroke-dasharray="4 3"/>
      ${strip('M7 32C14 45 106 45 113 32', '10 3', 2.3)}
      ${pair(`<circle cx="33" cy="39" r="2.55" fill="#101724" stroke="#a3abba"/><circle cx="33" cy="39" r="1" fill="${light}"/>`)}`;
  } else if (i === 1) {
    const wing = `<path d="M60 5L5 39L7 44L55 40Z" fill="#141c26" stroke="${edge}"/>
      <path d="M60 5L5 39L40 35L54 39Z" fill="${alloy}" stroke="${edge}" stroke-width="1.1"/>
      <path d="M18 34L47 16L41 29L29 34Z" fill="#364456" stroke="#111722"/>
      <path d="M21 31L40 19M28 28L32 31M35 24L39 27" stroke="#c5a474" stroke-width="1.2"/>
      <path d="M29 35L46 24" stroke="#121922" stroke-width="5" stroke-dasharray="1.3 1.3"/>
      <path d="M11 40Q20 19 30 31L33 40Z" fill="${alloy}" stroke="${edge}"/>
      <path d="M16 35H28M18 33H27" stroke="#151e29" stroke-width="1.3"/>
      <rect x="11" y="37" width="22" height="9" rx="3" fill="#0a101b" stroke="${edge}" stroke-width="1.6"/>
      ${strip('M14 41.5H30', '3 1.3', 3)}`;
    shape = `${pair(wing)}
      <path d="M42 42L49 16L60 5L71 16L78 42Z" fill="${alloy}" stroke="${edge}"/>
      <path d="M50 28C49 5 71 5 70 28Q60 33 50 28Z" fill="${glass}" stroke="${edge}"/>
      <path d="M52 22Q53 12 61 12" stroke="#d8edff" stroke-width="1.2" opacity=".74"/>
      <path d="M48 31L44 40M72 31L76 40" stroke="#d2ad7d" stroke-width="1.5"/>
      <path d="M50 31H70M49 34H71M48 37H72" stroke="${edge}" stroke-width="1.8"/>
      <rect x="42" y="39" width="36" height="11" rx="3.8" fill="#0a0c13" stroke="${edge}" stroke-width="1.6"/>
      ${strip('M46 44.5H74', '3.5 1.4', 3.8)}`;
  } else if (i === 3) {
    const rotor = (x, y) => `<g transform="translate(${x} ${y})">
      <ellipse cy="3" rx="15" ry="9" fill="#0b111e" stroke="${edge}"/>
      <ellipse rx="12" ry="6.5" fill="#111a23" stroke="${alloy}" stroke-width="6.4"/>
      ${strip('M-15 1C-14 13 14 13 15 1', '4 1', 2)}
      <ellipse rx="8" ry="4" fill="#0e1217" stroke="${light}" stroke-width="1.3"/>
      <ellipse rx="11" ry="7" stroke="#c3c3c3" stroke-width="1" stroke-dasharray="1 5"/>
    </g>`;
    shape = `${rotor(60, 11)}
      ${pair(`<path d="M50 11L16 32V40L57 41L60 14Z" fill="${alloy}" stroke="${edge}"/>
      <path d="M25 33L46 18M32 39L50 30" stroke="#212834" stroke-width="3"/>`)}
      <ellipse cx="60" cy="30" rx="21" ry="10" fill="${alloy}" stroke="${edge}"/>
      <path d="M43 27C43 9 77 9 77 27Q60 37 43 27Z" fill="${glass}" stroke="${edge}"/>
      <path d="M52 30Q50 14 60 14Q70 14 68 30" stroke="${edge}"/>
      ${strip('M42 29Q60 40 78 29', '5 1', 2)}
      <path d="M20 37H100V46H20Z" fill="${alloy}" stroke="${edge}"/>
      ${strip('M43 43H77', '5 1', 2)}
      ${rotor(22, 36)}${rotor(98, 36)}`;
  } else if (i === 4) {
    const flank = `<path d="M59 10L5 33V38L53 42Z" fill="${alloy}" stroke="${edge}"/>
      <path d="M48 17L6 33L45 31Z" fill="#99abbf"/>
      <path d="M13 34H33" stroke="#202634" stroke-width="4" stroke-dasharray="2 2"/>
      <path d="M5 30V39" stroke="${light}" stroke-width="3"/>
      <path d="M36 42V26Q42 17 50 24L55 43Z" fill="${alloy}" stroke="${edge}"/>
      <path d="M39 33L28 9L33 8L46 30Z" fill="${alloy}" stroke="${edge}"/>
      <path d="M30 12L35 11" stroke="${light}" stroke-width="2.5"/>
      <circle cx="42" cy="42" r="9" fill="#0f131b" stroke="${edge}" stroke-width="2"/>
      <circle cx="42" cy="42" r="6" fill="#223554" stroke="${light}" stroke-width="2"/>
      <circle cx="42" cy="42" r="3" fill="${light}"/>`;
    shape = `<path d="M60 3L45 24L48 45H72L75 24Z" fill="${alloy}" stroke="${edge}"/>
      <ellipse cx="60" cy="20" rx="8" ry="11" fill="${glass}" stroke="${edge}"/>
      <path d="M52 19Q60 16 68 19M52 27Q60 25 68 27" stroke="${edge}"/>
      <path d="M54 32H66V39H54Z" fill="#171a24"/>
      <path d="M55 33H65M55 35H65M55 37H65" stroke="#738aa6"/>
      ${strip('M54 42H66', '3 1', 3)}${pair(flank)}`;
  } else if (i === 5) {
    const pod = `<path d="M21 10H40L42 25V45L36 50H14L8 43V33Z" fill="${alloy}" stroke="${edge}"/>
      <path d="M17 18L36 18" stroke="#cb7844" stroke-width="4"/>
      <path d="M17 21H35M15 24H35M13 27H35" stroke="#161f2c" stroke-width="1.7"/>
      <path d="M12 29H36L41 34V46L35 50H14L8 43V34Z" fill="#17191e" stroke="${edge}"/>
      <path d="M14 34V44M35 34V44" stroke="${light}" stroke-width="2"/>
      <circle cx="24" cy="34" r="5" fill="${light}" stroke="${edge}" stroke-width="1.7"/>
      <circle cx="24" cy="45" r="5" fill="${light}" stroke="${edge}" stroke-width="1.7"/>
      <path d="M23 34H25M23 45H25" stroke="#ffe4cf" stroke-width="3"/>`;
    shape = `<path d="M36 44L42 12H78L84 44Z" fill="${alloy}" stroke="${edge}"/>
      <path d="M45 9H75V14H45Z" fill="${glass}" stroke="${edge}"/>
      <path d="M45 19H75M45 23H75M45 27H75" stroke="#2f3342" stroke-width="3"/>
      <path d="M44 30V22H76V30" stroke="#ce803f" stroke-width="3"/>
      <path d="M42 30H78V47H42Z" fill="#121925" stroke="${edge}"/>
      ${strip('M46 34H74', '4 1', 3)}
      <path d="M47 42H73" stroke="#867969" stroke-width="6" stroke-dasharray="7 2"/>
      ${pair(pod)}`;
  } else {
    shape = `<ellipse cx="60" cy="28" rx="49" ry="18.3" stroke="${edge}" stroke-width="11.5"/>
      <ellipse cx="60" cy="28" rx="49" ry="18.3" stroke="${alloy}" stroke-width="9.5"/>
      <ellipse cx="60" cy="28" rx="49" ry="18.3" stroke="#131927" stroke-width="8" stroke-dasharray="1.4 10"/>
      <path d="M19 23Q60 4 101 23" stroke="${light}" stroke-width="1.6" stroke-dasharray="8 2"/>
      <path d="M15 22L60 29L105 22M60 27V44" stroke="${edge}" stroke-width="5"/>
      <path d="M15 22L60 29L105 22M60 27V44" stroke="#121c28" stroke-width="2"/>
      <ellipse cx="60" cy="26" rx="18" ry="13.5" fill="${glass}" stroke="${edge}" stroke-width="1.4"/>
      <path d="M48 20Q52 14 60 15" stroke="#dcecff" opacity=".67" stroke-width="1.4"/>
      <path d="M43 22Q60 29 77 22M43 30Q60 37 77 30" stroke="${edge}" stroke-width="2.4"/>
      ${strip('M42 26Q60 33 78 26', '6 2')}
      ${pair(`<path d="M44 20L40 22V30L46 33Z" fill="${alloy}" stroke="#cfa674"/>`)}
      <path d="M6 28C9 54 111 54 114 28" stroke="${edge}" stroke-width="2.5"/>
      ${strip('M6 31C9 57 111 57 114 31', '8.5 2.6', 2.2)}`;
  }
  return `<svg viewBox="0 0 120 56" aria-hidden="true">
    <defs>
      <linearGradient id="${id}alloy" x1="0%" y1="0%" x2="82%" y2="75%">
        <stop stop-color="#344054"/><stop offset=".26" stop-color="#aabdcf"/>
        <stop offset=".43" stop-color="#516177"/><stop offset=".77" stop-color="#212939"/><stop offset="1" stop-color="#5c687c"/>
      </linearGradient>
      <linearGradient id="${id}edge" gradientUnits="userSpaceOnUse" x1="6" x2="114">
        <stop stop-color="#c4e2f4"/><stop offset=".18" stop-color="#51667e"/>
        <stop offset=".34" stop-color="#d1ebff"/><stop offset=".65" stop-color="#384960"/><stop offset=".88" stop-color="#94a7bb"/><stop offset="1" stop-color="#394156"/>
      </linearGradient>
      <radialGradient id="${id}glass" cx="32%" cy="10%" r="88%">
        <stop stop-color="#a5cbeb"/><stop offset=".33" stop-color="#354967"/>
        <stop offset=".68" stop-color="#101925"/><stop offset=".87" stop-color="#040814"/><stop offset="1" stop-color="#283348"/>
      </radialGradient>
    </defs>
    <g fill="none" stroke-linejoin="round">${shape}</g>
  </svg>`;
}
