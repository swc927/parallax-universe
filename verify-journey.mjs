// Replay actual UI controls in the distributable HTML. The virtual frame
// clock advances by known amounts so these tests also work on slow GPUs.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const file = pathToFileURL(resolve(process.argv[2] || 'dist/index.html')),
  folder = process.argv[3];
if (folder) mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({
    viewport: folder ? { width: 1200, height: 750 } : { width: 900, height: 570 },
    reducedMotion: 'no-preference',
  });
  page.setDefaultTimeout(200000);
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(e.message.slice(0, 380));
    console.log(errors.at(-1));
  });
  page.on('console', (m) => {
    if (m.type() === 'error' || /INVALID_OPERATION|CONTEXT_LOST/.test(m.text())) {
      errors.push(m.text().slice(0, 550));
      console.log(errors.at(-1));
    }
  });
  await page.addInitScript(() => {
    const next = requestAnimationFrame.bind(window),
      now = performance.now.bind(performance);
    let queue = [],
      time = 0;
    performance.now = () => time || now();
    window.requestAnimationFrame = (fn) =>
      time
        ? queue.push(fn)
        : next((t) => {
            fn(t);
            if (document.querySelector('#loading')?.hidden) time = t;
          });
    window.advanceFlight = (delta) => {
      const callbacks = queue;
      if (!time || callbacks.length === 0) throw Error('Missing simulation frame');
      queue = [];
      time += delta;
      callbacks.forEach((cb) => cb(time));
      const read = (sel) => document.querySelector(sel).textContent;
      return {
        world: read('#world'),
        speed: read('#speed'),
        alt: read('#alt'),
        mode: document.body.className,
        next: read('#route-name'),
        pad: read('#from-pad'),
        beam: document.querySelector('#beam').getAttribute('aria-pressed'),
      };
    };
    window.booted = () => time > 0 && queue.length > 0;
  });
  const press = (k) => page.keyboard.press(k);
  const click = (s) =>
    page.evaluate((selector) => {
      const el = document.querySelector(selector);
      if (!el || !el.offsetHeight) throw Error('Unavailable ' + selector);
      el.click();
    }, s);
  async function frames(count = 1, ms = 250) {
    let state;
    for (let n = 0; n < count; n++)
      state = await page.evaluate((delta) => window.advanceFlight(delta), ms);
    assert.deepEqual(errors, []);
    return state;
  }
  async function shot(label) {
    if (folder) await page.screenshot({ path: join(folder, label + '.jpg'), quality: 97 });
  }
  await page.goto(file.href);
  await page.waitForFunction(() => window.booted(), null, { polling: 150 });
  let state = await frames();
  assert.equal(state.next, 'Fly to Moon');
  console.log('Earth orbit');
  await shot('earth');
  await click('#beam');
  await page.keyboard.down('w');
  state = await frames(3);
  assert.equal(state.beam, 'true');
  await shot('departure');
  state = await frames(4);
  assert.match(state.mode, /guiding/);
  assert.equal(state.world, 'Moon');
  state = await frames(24);
  await page.keyboard.up('w');
  assert.doesNotMatch(state.mode, /guiding/);
  assert.equal(state.world, 'Moon');
  assert.equal(parseFloat(state.speed), 0);
  await shot('arrival');
  console.log('Manual departure, assisted Moon arrival');
  await press('t');
  await press('g');
  await click('[data-track=mars]');
  await frames();
  await click('#route');
  state = await frames(3);
  assert.match(state.mode, /guiding/);
  assert.equal(state.world, 'Mars');
  await press('c');
  await frames(2);
  await shot('guided');
  await press('Space');
  state = await frames();
  assert.equal(parseFloat(state.speed), 0);
  assert.doesNotMatch(state.mode, /guiding/);
  await press('p');
  await page.keyboard.down('Shift');
  state = await frames(22);
  await page.keyboard.up('Shift');
  assert.doesNotMatch(state.mode, /guiding/);
  assert.equal(state.world, 'Mars');
  assert.equal(parseFloat(state.speed), 0);
  console.log('Mars course, stop, resume, boost and arrival');
  await press('m');
  await click('[data-go=earth]');
  await frames(2, 1200);
  await frames();
  await shot('cockpit1');
  if (folder) {
    for (let n = 2; n <= 6; n++) {
      await press(String(n));
      await frames(2);
      await shot('cockpit' + n);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await frames(2);
    await shot('phone-seat');
    await press('c');
    await frames();
    await shot('phone');
    await page.setViewportSize({ width: 1200, height: 750 });
    await press('4');
    await frames();
  } else await press('c');
  await press('u');
  await click('[data-era=song]');
  await press('Space');
  await frames(1, 80);
  await frames();
  await shot('song');
  await press('n');
  await press('b');
  await frames(13, 80);
  await shot('off');
  await click('#beam');
  state = await frames(2, 80);
  assert.match(state.mode, /flying/);
  assert.equal(state.beam, 'true');
  await shot('on');
  await press('c');
  await frames(2, 80);
  await shot('beam-seat');
  await press('c');
  console.log('Local searchlight and cockpit');
  await press('u');
  await click('[data-era=modern]');
  await press('Space');
  await frames(1, 80);
  await frames();
  await shot('modern');
  await press('n');
  await press('b');
  await frames(15, 80);
  await shot('night');
  await press('n');
  await press('2');
  await press(']');
  await page.keyboard.down('w');
  await page.keyboard.down('Shift');
  state = await frames(47, 80);
  assert(parseInt(state.pad) > 108, 'Fly through the previous waterfront boundary');
  await shot('beyond');
  await page.keyboard.up('w');
  await page.keyboard.up('Shift');
  await press('r');
  state = await frames();
  assert.doesNotMatch(state.mode, /flying/);
  assert.equal(state.pad, '0 m from pad');
  console.log(
    'PASS | Guided flight, course selection, braking, beam, extended local flight and pad return',
  );
} finally {
  await browser.close();
}
