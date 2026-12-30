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
  const expectSwim = async () => {
    assert.equal(await page.locator('#reef-free').getAttribute('aria-pressed'), 'true');
    const before = await read('#reef-depth');
    await page.keyboard.down('e');
    await frames(5, 80);
    await page.keyboard.up('e');
    assert(parseFloat(await read('#reef-depth')) < parseFloat(before));
  };
  await shot('earth');
  await click('#reef-inline');
  await frames(2, 80);
  await shot('wide');
  await expectSwim();
  await click('#reef-fish');
  const seen = new Set();
  for (let i = 0; i < 10; i++) {
    await frames(2, 80);
    const name = await read('#reef-name');
    seen.add(name);
    await shot('life-' + i);
    assert((await read('#reef-detail')).length > 15);
    await click('#reef-next');
  }
  assert.equal(seen.size, 10);
  console.log([...seen].join(', '));
  await press('Escape');
  await frames();
  assert.equal(await page.locator('#lagoon').count(), 0);
  await press('l');
  await press('Space');
  await frames(4, 80);
  await shot('landed');
  await press('u');
  await click('#reef-entry');
  await frames(2, 80);
  await click('#reef-coral');
  await frames();
  assert.equal(await page.locator('#reef-coral').getAttribute('aria-pressed'), 'true');
  await press('f');
  await frames();
  await expectSwim();
  await click('#reef-exit');
  await frames();
  assert.match(await page.locator('body').getAttribute('class'), /landed/);
  await page.setViewportSize({ width: 390, height: 844 });
  await frames(2);
  await shot('mobile-earth');
  await click('#reef-inline');
  await frames();
  await shot('mobile-reef');
  await click('#reef-fish');
  await frames();
  await shot('mobile-fish');
  await click('#reef-next');
  await frames();
  await click('#reef-free');
  await click('#reef-exit');
  await frames();
  await press('Shift+u');
  await frames();
  await press('Shift+u');
  await frames();
  assert.equal(await page.locator('#lagoon').count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    'PASS reef entry from orbit and surface, 10 close-ups, depth change, return, phone, repeated dives',
  );
} finally {
  await browser.close();
}
