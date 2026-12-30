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
  const log = async (label) => {
    console.log(
      label,
      ...(await page.evaluate(() =>
        ['depth-zone', 'depth-course', 'sea-depth', 'sea-floor', 'sea-name', 'sea-response'].map(
          (id) => document.getElementById(id).textContent,
        ),
      )),
    );
    await shot(label);
  };
  const zone = () => read('#depth-zone');
  const status = () => read('#sea-response');
  const brightness = async () =>
    page.evaluate(() => {
      window.advanceFlight(0);
      const frame = document.createElement('canvas');
      frame.width = 128;
      frame.height = 80;
      const ctx = frame.getContext('2d');
      ctx.drawImage(document.querySelector('body>canvas'), 0, 0, 128, 80);
      const pixels = ctx.getImageData(0, 0, 128, 80).data;
      const values = [];
      for (let i = 0; i < pixels.length; i += 4)
        values.push(pixels[i] * 0.21 + pixels[i + 1] * 0.72 + pixels[i + 2] * 0.07);
      values.sort((a, b) => a - b);
      return values[Math.floor(values.length * 0.5)];
    });
  await click('#trench-entry');
  await press('Space');
  await frames(37, 80);
  await log('sun');
  assert(await wet());
  assert.match(await zone(), /Sunlight/);
  const sun = await brightness();
  for (let i = 0; i < 50; i++) {
    await frames(11, 80);
    if ((await value('depth')) > 646) break;
  }
  await click('#depth-hold');
  await frames(4, 80);
  await log('twilight');
  assert.match(await zone(), /Twilight/);
  const dusk = await brightness();
  const paused = await value('depth');
  await press('t');
  await frames(7, 80);
  assert.equal(await value('depth'), paused);
  await log('torch');
  await click('#sea-shine');
  await frames(22, 80);
  await log('shine');
  assert.equal(await read('#sea-follow'), 'Stop');
  assert(await page.locator('#sea-contact').evaluate((e) => e.classList.contains('reacting')));
  await press('c');
  await frames(17, 80);
  await log('cockpit');
  await press('c');
  await press('t');
  await press('Space');
  await click('#depth-open');
  await frames(2, 80);
  await shot('list');
  await click('#depth-1800');
  await frames(65, 80);
  await log('midnight');
  assert.match(await zone(), /Midnight/);
  assert.equal(await value('depth'), 1800);
  const night = await brightness();
  console.log('Median water luminance', sun, dusk, night);
  assert(sun > dusk && dusk > night);
  await click('#depth-open');
  await click('#depth-10935');
  await frames(66, 80);
  await log('abyss');
  assert.match(await zone(), /Abyssal/);
  await frames(78, 80);
  await log('hadal');
  assert.match(await zone(), /Hadal/);
  await frames(167, 80);
  await log('bottom');
  assert.equal(await zone(), 'Challenger Deep');
  assert.equal(await value('floor'), 1.1);
  assert.equal((await value('depth')) + (await value('floor')), 10935);
  await press('t');
  await frames(9, 80);
  await log('bottomlight');
  assert.match(await status(), /light|display|glare/i);
  await click('#depth-hold');
  await frames(36, 80);
  assert.equal(await value('floor'), 11.1);
  await log('ridge');
  await page.setViewportSize({ width: 390, height: 844 });
  await frames(6, 80);
  await log('phone');
  await click('#depth-open');
  await shot('phone-list');
  await click('#depth-10935');
  await frames(43, 80);
  assert.equal(await zone(), 'Challenger Deep');
  await hold(['e'], 8);
  await press('Space');
  await frames(3, 80);
  const climbed = await value('depth');
  assert(climbed < 10933);
  await hold(['q'], 16);
  await frames(4, 80);
  assert((await value('depth')) > climbed);
  await click('#sea-rise');
  await frames(287, 80);
  await shot('rise');
  assert(!(await wet()));
  assert.match(await read('#coordinates'), /11.37[0-9]° N.*142.59[0-9]° E/);
  await press('t');
  await press('r');
  await frames(3, 80);
  await shot('phone-start');
  await click('#ocean-entry');
  await press('Space');
  await frames(47, 80);
  await click('#trench-link');
  await frames(35, 80);
  await shot('transfer');
  assert(await page.locator('#section-depth').isVisible());
  await click('#depth-hold');
  await frames(2, 80);
  await click('#depth-open');
  await click('#depth-720');
  await frames(110, 80);
  assert.equal(await value('depth'), 720);
  await press('l');
  await frames(4, 1150);
  assert(!(await wet()));
  await press('Shift+m');
  await press('Space');
  await frames(36, 80);
  assert(await page.locator('#section-depth').isVisible());
  await press('r');
  await frames(4, 80);
  assert(!(await wet()));
  assert.deepEqual(errors, []);
  console.log(
    'PASS trench launch, measured light falloff, directed reaction, depth zones, final clearance, manual ascent and descent, mobile controls, ocean transfer and return',
  );
} finally {
  await browser.close();
}
