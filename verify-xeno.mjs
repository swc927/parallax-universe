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
        'sea-pair',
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
    for (let i = 0; i < 25 && (await read('#sea-name')) !== name; i++) {
      await click('#sea-select');
      await frames(1, 60);
    }
    assert.equal(await read('#sea-name'), name);
  };
  async function travel(world) {
    await click('#aq-map');
    await click('#aq-' + world);
    await skip();
  }
  const visible = (sel) => page.locator(sel).isVisible();
  async function release() {
    await open();
    await frames(3, 80);
    await click('#aq-release');
    await frames(50, 80);
  }
  await press('Shift+o');
  await skip();
  await cycle('Bottlenose dolphin');
  await click('#sea-absorb');
  await frames(37, 80);
  const [dolphin] = await aboard();
  assert.equal(dolphin.kind, 'dolphin');
  await open();
  await frames(5, 80);
  await travel('trappiste');
  await log('ice');
  for (const name of ['Aurora veilray', 'Prism glassfin', 'Crown glider']) await cycle(name);
  await release();
  await log('visitor');
  assert.equal((await released())[0].at.world, 'trappiste');
  await click('#pair-watch');
  await frames(24, 80);
  await log('meet');
  assert.equal(await read('#pair-watch'), 'Ship view');
  const distance = await read('#pair-gap');
  const labels = new Set();
  for (let n = 0; n < 4; n++) {
    await frames(16, 80);
    labels.add(await read('#pair-stage'));
    await log('swim' + n);
  }
  assert(labels.has('Swimming together'));
  assert.notEqual(distance, await read('#pair-gap'));
  await click('#pair-swap');
  await frames(6, 80);
  const partner = await read('#sea-name');
  assert.match(partner, /Aurora veilray|Prism glassfin|Crown glider/);
  await log('select');
  await click('#sea-absorb');
  await frames(37, 80);
  const [alien] = await aboard();
  assert.equal(alien.name, partner);
  assert.equal(alien.source.world, 'trappiste');
  assert.equal((await released()).length, 1);
  await open();
  await frames(39, 80);
  await log('tank');
  assert.equal(await read('#aq-name'), partner);
  assert.match(await read('#aq-source'), /TRAPPIST-1 e/i);
  await travel('earth');
  await release();
  await log('earth');
  assert.equal((await released()).find((a) => a.id === alien.id).at.world, 'earth');
  await click('#pair-watch');
  await frames(37, 80);
  await log('home');
  assert.match(await read('#pair-names'), /whale|dolphin|shark|turtle/i);
  await page.setViewportSize({ width: 390, height: 844 });
  await frames(9, 80);
  await log('phone');
  for (const sel of ['#pair-watch', '#pair-swap', '#sea-absorb', '#trench-link']) {
    const box = await page.locator(sel).boundingBox();
    assert(box.x >= 0 && box.x + box.width <= 390, sel + ' off screen');
  }
  await click('#pair-swap');
  await frames(5, 80);
  await click('#sea-shine');
  await frames(14, 80);
  await log('phone-light');
  assert.equal(await read('#pair-stage'), 'Searchlight');
  assert.match(await read('#sea-response'), /beam/);
  await press('t');
  await frames(9, 80);
  assert.notEqual(await read('#pair-stage'), 'Searchlight');
  await click('#pair-swap');
  await click('#pair-watch');
  await frames(5, 80);
  await log('phone2');
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.reload();
  await page.waitForFunction(() => window.booted(), null, { polling: 150 });
  await frames();
  await press('Shift+i');
  await frames(3, 80);
  await travel('visit-' + alien.id);
  await frames(26, 80);
  await log('revisit');
  assert((await read('#sea-name')).startsWith(partner));
  await click('#sea-absorb');
  await frames(38, 80);
  assert.deepEqual(await aboard(), [alien]);
  await open();
  await frames(3, 80);
  await travel('proximab');
  await log('warm');
  for (const name of ['Solar sailfish', 'Ember eel', 'Orchid dart']) await cycle(name);
  await cycle('Solar sailfish');
  await click('#sea-shine');
  await frames(23, 80);
  await log('light');
  assert.equal(await read('#sea-response'), 'Flaring its sail');
  await press('t');
  await click('#sea-all');
  await frames(38, 80);
  const group = await aboard();
  assert.equal(
    new Set(group.filter((a) => a.source.world === 'proximab').map((a) => a.kind)).size,
    3,
  );
  await open();
  await frames(5, 80);
  await page.selectOption('#aq-choose', String(group.find((a) => a.kind === 'sail').id));
  await frames(42, 80);
  await log('sail');
  await travel('earth');
  await open();
  await frames(3, 80);
  await click('#aq-all');
  await frames(77, 80);
  await log('shoal');
  assert.equal((await aboard()).length, 0);
  assert.equal((await released()).filter((a) => a.at.world === 'earth').length, group.length);
  assert(await visible('#sea-pair'));
  assert.equal(new Set((await records()).map((a) => a.id)).size, group.length + 1);
  assert.deepEqual(errors, []);
  console.log(
    'PASS · six native species, dolphin encounter, observation, switching, alien return to Earth, portrait controls, restored identity and group release',
  );
} finally {
  await browser.close();
}
