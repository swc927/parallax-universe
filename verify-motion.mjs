// Drive the same standalone WebGL file at a repeatable 10 Hz while testing sky controls.
// Optional second argument writes a sequence of frames in the chosen directory.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const input = resolve(process.argv[2] || 'dist/index.html'),
  out = process.argv[3];
if (out) mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  const p = await browser.newPage({
    viewport: { width: 960, height: 600 },
    reducedMotion: 'no-preference',
  });
  p.setDefaultTimeout(90000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('INVALID_OPERATION'))
      errors.push(m.text().slice(0, 550));
  });
  await p.addInitScript(() => {
    const next = requestAnimationFrame.bind(window);
    let stamp = 0,
      waiting = [];
    window.requestAnimationFrame = (fn) => {
      if (stamp) return waiting.push(fn);
      return next((t) => {
        fn(t);
        if (document.querySelector('#loading')?.hidden) stamp = t;
      });
    };
    window.testFrame = () => {
      if (!stamp || !waiting.length) throw Error('No active simulation');
      stamp += 100;
      const work = waiting;
      waiting = [];
      for (const fn of work) fn(stamp);
      const read = (s) => document.querySelector(s).textContent;
      return {
        alt: read('#alt'),
        speed: read('#speed'),
        clock: read('#skyTime'),
        rate: read('#skyRate'),
        moon: read('#tag'),
      };
    };
    window.simReady = () => stamp > 0 && waiting.length > 0;
  });
  await p.goto(pathToFileURL(input).href);
  await p.waitForFunction(() => window.simReady(), null, { polling: 150 });
  const step = () => p.evaluate(() => window.testFrame());
  const start = await step();
  assert.equal(start.rate, '5 min/s');
  const count = out ? 90 : 11;
  let state;
  for (let i = 0; i < count; i++) {
    state = await step();
    if (out)
      await p.screenshot({
        type: 'jpeg',
        quality: 94,
        path: join(out, String(i).padStart(3, '0') + '.jpg'),
      });
  }
  assert.notEqual(state.clock, start.clock);
  assert.equal(state.alt, start.alt);
  assert.notEqual(state.moon, start.moon);
  console.log('Moving Moon, fixed pilot altitude', start, state);
  const press = (k) => p.keyboard.press(k);
  for (const mode of ['30 min/s', '6 hr/s', '1×', 'Paused']) {
    await press('y');
    state = await step();
    assert.equal(state.rate, mode);
  }
  const a = await step();
  await p.keyboard.down('w');
  const b = await step();
  await p.keyboard.up('w');
  assert.equal(a.clock, b.clock);
  assert.notEqual(a.alt, b.alt);
  await press('Space');
  await step();
  await press('i');
  await step();
  assert.match(await p.locator('.panel').textContent(), /research station/);
  await press('Escape');
  await press('y');
  assert.equal((await step()).rate, '5 min/s');
  await press('o');
  assert.notEqual((await step()).speed, '0 km/s');
  await press('Space');
  assert.equal((await step()).speed, '0 km/s');
  assert.deepEqual(errors, []);
  console.log(
    'PASS | Orbital motion and clock controls, manual flight while paused, automatic orbit and braking',
  );
} finally {
  await browser.close();
}
