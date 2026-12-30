// The eastern basin fix and bottom datum follow the 2021 submersible survey.
// The terrain between soundings and the vehicle's transit speeds are fictional.
export const CHALLENGER = 10935;
export const BASIN = { lat: 11 + 22.4 / 60, lon: 142 + 35.6 / 60, heading: 0 };
export const STOPS = [
  ['Sunlight', 35],
  ['Twilight', 720],
  ['Midnight', 1800],
  ['Abyssal', 4520],
  ['Hadal', 7600],
  ['Challenger Deep', CHALLENGER],
];
export function zone(depth) {
  return depth < 200
    ? 'Sunlight'
    : depth < 1000
      ? 'Twilight'
      : depth < 4000
        ? 'Midnight'
        : depth < 6000
          ? 'Abyssal'
          : 'Hadal';
}
// Compress the dynamic range to retain a readable upper water column.
// No daylight term survives below the bottom of the twilight zone.
export function daylight(depth, day) {
  const d = Math.max(0, depth);
  if (d >= 1000) return 0;
  return (
    (0.069 + 0.931 * day) *
    (0.62 * Math.exp(-d * 0.032) + 0.38 * Math.exp(-d * 0.005)) *
    (1 - d / 1000)
  );
}
export function transitSpeed(depth, gap, fast) {
  const ramp = Math.min(1, 0.026 + Math.max(depth, 0) * 0.002);
  const v = Math.min((fast ? 890 : 540) * ramp, Math.max(2.4, Math.abs(gap) * 1.7));
  return Math.sign(gap) * v;
}
