import { dynasties } from './dynasties.js';

export const eras = [
  {
    id: 'lake',
    name: 'Lakeshore',
    zh: '湖畔',
    dates: 'Present day',
    note: 'Walk among the pines, watch birds and follow the waterline.',
  },
  {
    id: 'jehol',
    name: 'Early Cretaceous',
    zh: '白堊紀',
    dates: 'About 125 million years ago',
    note: 'Explore a Jehol lake in Liaoning with Yutyrannus, Psittacosaurus and the early bird Confuciusornis.',
  },
  ...dynasties,
];

export function eraMenu(selected) {
  return (
    '<p class="intro">Choose a scene to land in. These imagined landscapes show changes in wildlife, architecture and river travel.</p><div class="periods">' +
    eras
      .map(
        ({ id, name, zh, dates, note }, i) =>
          (i === 2 ? '<h3>China through time <span lang="zh">中國歷代</span></h3>' : '') +
          '<button class="period" data-era="' +
          id +
          '" aria-pressed="' +
          (selected === id) +
          '"><div lang="zh">' +
          zh +
          '</div><section><strong>' +
          name +
          '</strong><small>' +
          dates +
          '</small><p>' +
          note +
          '</p></section></button>',
      )
      .join('') +
    '</div><p>Each period is a separate interpretation. The orbital Earth map and positions in space stay on the simulation clock.</p>'
  );
}
