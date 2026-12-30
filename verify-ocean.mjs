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
const browser = await chromium.launch({
  args:
    process.platform === 'darwin'
      ? ['--use-angle=metal', '--enable-gpu']
      : ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'no-preference',
    hasTouch: false,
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
      return { mode: document.body.className };
    };
    window.booted = () => time > 0 && queue.length > 0;
  });
  const press = (k) => page.keyboard.press(k);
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
  await frames();
  async function click(sel) {
    const rect = await page.locator(sel).boundingBox();
    assert(rect?.width > 0, sel + ' invisible');
    const x = rect.x + rect.width / 2,
      y = rect.y + rect.height / 2;
    const target = await page.evaluate(
      ([x, y]) => document.elementFromPoint(x, y)?.closest('button')?.id,
      [x, y],
    );
    assert.equal('#' + target, sel, 'Control obscured');
    await page.mouse.click(x, y);
  }
  const read = (sel) => page.locator(sel).innerText();
  const value = async (id) => parseFloat(await read('#sea-' + id));
  const wet = () => page.locator('#sea-contact').isVisible();
  async function hold(keys, n) {
    for (const key of keys) await page.keyboard.down(key);
    await frames(n, 80);
    for (const key of keys.reverse()) await page.keyboard.up(key);
  }
  await shot('start');
  await click('#ocean-entry');
  await press('Space');
  await frames(2, 80);
  await shot('hover');
  assert.equal(await wet(), false);
  await frames(36, 80);
  assert((await wet()) && (await value('depth')) > 4);
  await shot('dive');
  // Select the broadside whale through the scenery, then return to manual.
  await page.mouse.click(726, 283);
  await frames(2, 80);
  assert.equal(await read('#sea-follow'), 'Stop');
  assert.equal(await read('#sea-name'), 'Humpback whale');
  await click('#sea-follow');
  await press('c');
  await frames(4, 80);
  await shot('seat');
  assert((await page.locator('[data-deck=surface]').count()) > 0);
  await press('c');
  await frames(2, 80);
  const sightings = new Set();
  await click('#sea-follow');
  for (let k = 0; k < 4; k++) {
    if (k) await click('#sea-select');
    const animal = await read('#sea-name');
    sightings.add(animal);
    await frames(34, 80);
    console.log(animal, await read('#sea-range'), await read('#sea-response'));
    await shot('follow' + k);
    assert.equal(await read('#sea-follow'), 'Stop');
  }
  assert.equal(sightings.size, 4);
  await press('Space');
  await frames(3, 80);
  assert.equal(await read('#sea-follow'), 'Follow');
  await press('t');
  await frames(9, 80);
  await shot('light');
  assert(await page.locator('#beam-controls').isVisible());
  await press('t');
  await press('3');
  await frames(2, 80);
  const before = await value('trip');
  await hold(['Shift', 'w', 'q'], 38);
  await shot('deep');
  assert((await value('trip')) > before + 25);
  assert((await value('floor')) > 0.95);
  await press('b');
  await frames(82, 80);
  await shot('rise');
  assert.equal(await wet(), false);
  console.log('Surface at', await read('#coordinates'));
  assert.match(await read('#actions'), /Dive here/);
  await hold(['q'], 34);
  await frames(3, 80);
  assert(await wet());
  await shot('direct');
  await hold(['e'], 54);
  assert.equal(await wet(), false);
  await press('r');
  await frames(3, 80);
  assert(!(await page.locator('body').getAttribute('class')).includes('flying'));
  // The featured lakeshore should accept manual entry without the shortcut.
  await press('b');
  await frames(14, 80);
  await hold(['w'], 33);
  await press('Space');
  await frames(3, 80);
  console.log('Lake', await read('#actions'), await read('#from-pad'));
  await shot('lake');
  assert.match(await read('#actions'), /Dive here/);
  await hold(['q'], 48);
  await shot('lake-dive');
  assert(await wet());
  for (let i = 1; i <= 6; i++) {
    await press(String(i));
    await press('c');
    await frames(2, 80);
    assert((await page.locator('[data-deck=surface]').count()) > 0);
    await press('c');
    await frames(2, 80);
  }
  await press('n');
  await frames(2, 80);
  await press('2');
  await press(']');
  await hold(['w', 'Shift'], 217);
  console.log('Extended flight', await read('#sea-trip'));
  assert.match(await read('#sea-trip'), /km/);
  assert((await value('trip')) > 1.03);
  await shot('cruise');
  await press('g');
  await frames(3, 80);
  assert.equal(await wet(), false);
  await press('g');
  await frames(4, 80);
  await press('r');
  await frames(4, 80);
  await page.setViewportSize({ width: 390, height: 844 });
  await frames(2, 80);
  await shot('mobile');
  await press('Shift+u');
  await frames(2, 80);
  await click('#reef-free');
  await hold(['Shift', 'd'], 38);
  assert.equal(await read('#reef-location'), 'Open ocean');
  await shot('swim');
  await click('#reef-pilot');
  await press('Space');
  await frames(45, 80);
  assert(await wet());
  await shot('phone');
  await click('#sea-select');
  await click('#sea-follow');
  await frames(12, 80);
  await shot('phoneTrack');
  await click('#sea-rise');
  await frames(33, 80);
  assert.equal(await wet(), false);
  await click('#ocean-entry');
  await frames(38, 80);
  assert(await wet());
  await press('l');
  await frames(3, 1150);
  assert.equal(await wet(), false);
  assert(!(await page.locator('body').getAttribute('class')).includes('landed'));
  await shot('orbit');
  assert.deepEqual(errors, []);
  console.log(
    'PASS Ocean flight · dive, follow four species, cockpit, beam, deep flight, resurfacing, re-entry, free swim, phone layout and orbit',
  );
} finally {
  await browser.close();
}
