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
export function badge(i) {
  const color = ['#5dfcff', '#ffc166', '#d196ff'][i],
    id = 'metal' + i + ++seq;
  const shape = [
    '<path d="M4 34Q12 24 39 20Q44 5 60 5T81 20Q109 23 116 34Q112 47 60 48Q9 47 4 34Z"/><ellipse cx="60" cy="17" rx="19" ry="8" fill="#253647"/><ellipse cx="60" cy="13" rx="14" ry="5"/><path d="M4 34Q60 47 116 34M37 21Q60 30 83 21" fill="none" stroke="' +
      color +
      '" stroke-width="3"/>',
    '<path d="M4 41L60 4L116 41L64 35L60 42L54 35Z"/><path d="M54 34L60 10L66 34Z" fill="#192633"/><path d="M6 41l31-4m44 0 32 4M51 41h18" stroke-width="4" stroke="' +
      color +
      '"/>',
    '<ellipse cx="60" cy="27" rx="50" ry="18" fill="none" stroke="url(#' +
      id +
      ')" stroke-width="9"/><ellipse cx="60" cy="28" rx="48" ry="18" fill="none" stroke="' +
      color +
      '" stroke-width="2"/><ellipse cx="60" cy="25" rx="16" ry="12"/>',
  ][i];
  return (
    '<svg viewBox="0 0 120 56"><defs><linearGradient id="' +
    id +
    '" x1="35%" x2="61%" y2="100%"><stop stop-color="#fff"/><stop offset=".34" stop-color="#6f8298"/><stop offset=".53" stop-color="#d5e5f2"/><stop offset=".7" stop-color="#3c5265"/><stop offset="1" stop-color="#132332"/></linearGradient></defs><g fill="url(#' +
    id +
    ')">' +
    shape +
    '</g></svg>'
  );
}
let seq = 0;
