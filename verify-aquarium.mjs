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

  const wet = () => page.locator('#sea-contact').isVisible();
  async function hold(keys, n) {
    for (const key of keys) await page.keyboard.down(key);
    await frames(n, 80);
    for (const key of keys.reverse()) await page.keyboard.up(key);
  }
  const records = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem('parallax-aquarium-1') || '[]'));
  const aboard = async () => (await records()).filter((a) => !a.at);
  const released = async () => (await records()).filter((a) => a.at);
  const open = () => click('#sea-aquarium');
  const log = async (label) => {
    const s = await page.evaluate(() =>
      [
        'sea-name',
        'sea-response',
        'sea-range',
        'sea-depth',
        'aq-name',
        'aq-tag',
        'aq-message',
        'sea-world',
        'sea-lift',
      ]
        .map((k) => {
          const o = document.getElementById(k);
          return o?.getClientRects().length && o.innerText.replaceAll('\n', ' ');
        })
        .filter(Boolean),
    );
    console.log(label, ...s);
    await shot(label);
  };
  async function skip() {
    await press('Space');
    await frames(2, 80);
    await frames(36, 80);
    assert(await page.locator('#sea-lift').isVisible());
  }
  const cycle = async (name) => {
    for (let i = 0; i < 16 && (await read('#sea-name')) !== name; i++) {
      await click('#sea-select');
      await frames(1, 60);
    }
    assert.equal(await read('#sea-name'), name);
  };
  await press('Shift+h');
  await frames(2, 80);
  await click('#bay-aquarium');
  await frames(4, 80);
  await log('empty');
  assert.equal(await read('#aq-name'), 'No animals aboard');
  await click('#aq-map');
  await click('#aq-earth');
  await skip();
  await log('earth');
  await cycle('Humpback whale');
  await click('#sea-absorb');
  await frames(13, 80);
  await log('lift');
  assert.equal((await records()).length, 0);
  await click('#sea-cancel');
  await frames(3, 80);
  assert.equal((await records()).length, 0);
  await cycle('Humpback whale');
  await click('#sea-absorb');
  await frames(36, 80);
  await log('collected');
  const [whale] = await aboard();
  assert.equal(whale.kind, 'whale');
  const count = Number(await read('#sea-all b'));
  assert(count >= 2);
  await press('Shift+t');
  await frames(10, 80);
  await log('group');
  await frames(27, 80);
  await log('sweep');
  assert.equal((await aboard()).length, 1 + count);
  await open();
  await frames(10, 80);
  await log('deck');
  const start = await page.locator('#aquarium').getAttribute('data-walk');
  await hold(['w', 'd'], 26);
  await log('stroll');
  assert.notEqual(await page.locator('#aquarium').getAttribute('data-walk'), start);
  await hold(['w'], 35);
  assert.equal((await page.locator('#aquarium').getAttribute('data-walk')).split(',')[1], '0.90');
  await click('#aq-next');
  await frames(30, 80);
  await log('focus');
  await click('#aq-exit');
  await frames(2, 80);
  assert(await wet());
  await press('Shift+i');
  await frames(2, 80);
  await page.selectOption('#aq-choose', String(whale.id));
  await frames(55, 80);
  await log('whale');
  await click('#aq-map');
  await click('#aq-trappiste');
  await skip();
  await log('ice');
  assert(await wet());
  assert.match(await read('#sea-name'), /Aurora veilray|Prism glassfin|Crown glider/);
  await open();
  await frames(6, 80);
  await log('ice-deck');
  assert.equal(await read('#aq-name'), whale.name);
  await click('#aq-release');
  await frames(22, 80);
  await click('#sea-cancel');
  await frames(4, 80);
  assert.equal((await aboard()).length, count + 1);
  await open();
  await frames(2, 80);
  await click('#aq-release');
  await frames(15, 80);
  await log('ice-release');
  assert.equal((await released()).length, 0);
  await frames(44, 80);
  await log('ice-response');
  assert.equal((await released())[0].at.world, 'trappiste');
  assert.equal(await read('#sea-response'), 'Sounding below the ice');
  await click('#sea-shine');
  await frames(16, 80);
  await log('ice-light');
  assert.match(await read('#sea-response'), /beam/);
  await press('t');
  await frames(5, 80);
  await press('b');
  await frames(70, 80);
  assert(!(await page.locator('#sea-lift').isVisible()));
  await press('b');
  await frames(49, 80);
  assert(await wet());
  await page.reload();
  await page.waitForFunction(() => window.booted(), null, { polling: 150 });
  await frames();
  await press('Shift+i');
  await frames(2, 80);
  await click('#aq-map');
  await log('return');
  await click('#aq-visit-' + whale.id);
  await skip();
  await frames(30, 80);
  await log('found');
  assert.match(await read('#sea-name'), /A001/);
  await click('#sea-absorb');
  await frames(38, 80);
  await log('recaptured');
  assert.deepEqual(
    (await aboard()).find((a) => a.id === whale.id),
    whale,
  );
  assert.equal((await records()).length, count + 1);
  await open();
  await frames(7, 80);
  await click('#aq-map');
  await click('#aq-proximab');
  await skip();
  await log('warm');
  await open();
  await frames(2, 80);
  await click('#aq-all');
  await frames(14, 80);
  await log('burst');
  await frames(46, 80);
  await log('warm-response');
  assert.equal(await read('#sea-response'), 'Rising in warm water');
  assert.equal((await aboard()).length, 0);
  assert.equal((await released()).length, 1 + count);
  await press('Shift+i');
  await frames(3, 80);
  await log('empty-after');
  await click('#aq-map');
  await click('#aq-trench');
  await skip();
  await click('#depth-open');
  await click('#depth-720');
  await frames(178, 80);
  await log('trench');
  await cycle('Atolla jelly');
  await click('#sea-absorb');
  await frames(36, 80);
  assert.equal((await aboard())[0].kind, 'jelly');
  await open();
  await frames(35, 80);
  await log('night');
  assert.equal(await page.locator('#aq-night').getAttribute('aria-pressed'), 'true');
  await page.setViewportSize({ width: 390, height: 844 });
  await frames(3, 80);
  await log('phone');
  await click('#aq-focus');
  await frames(18, 80);
  await log('phone-focus');
  await click('#aq-release');
  await frames(45, 80);
  await log('phone-release');
  assert.equal((await aboard()).length, 0);
  await click('#sea-absorb');
  await frames(36, 80);
  assert.equal((await aboard())[0].kind, 'jelly');
  await open();
  await click('#aq-map');
  await frames();
  await log('phone-menu');
  await press('Escape');
  await click('#aq-exit');
  await frames();
  assert.deepEqual(errors, []);
  console.log(
    'PASS aquarium · capture, cancellation, sweep, walk, release, reload, same ID, two oceans and trench',
  );
} finally {
  await browser.close();
}
