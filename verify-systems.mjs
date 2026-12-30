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
    viewport: folder ? { width: 880, height: 550 } : { width: 700, height: 460 },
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
  const click = async (sel) => {
    const p = page.locator(sel).first();
    await p.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const rect = await p.boundingBox();
    assert(rect?.width > 0, sel + ' hidden');
    const x = rect.x + rect.width / 2,
      y = rect.y + rect.height / 2;
    const hit = await p.evaluate(
      (el, [x, y]) =>
        el.contains(document.elementFromPoint(x, y))
          ? 'ok'
          : document.elementFromPoint(x, y)?.outerHTML?.slice(0, 110),
      [x, y],
    );
    assert.equal(hit, 'ok', 'Missed ' + sel + ' at ' + x + ',' + y + ' hit ' + hit);
    await page.mouse.click(x, y);
  };
  await page.goto(file.href);
  await page.waitForFunction(() => window.booted(), null, { polling: 150 });
  await frames();

  console.log('Booted');
  const power = () => page.locator('#beam-power').inputValue();
  const size = () => page.locator('#beam-size').inputValue();
  const score = () => page.locator('#arsenal').getAttribute('data-score');
  const droneCount = () => page.locator('.drone:visible').count();
  const moveSlider = async (id, ratio) => {
    const rect = await page.locator('#beam-' + id).boundingBox();
    assert(rect && rect.width > 45);
    await page.mouse.click(rect.x + 6 + (rect.width - 12) * ratio, rect.y + rect.height / 2);
  };
  await shot('start');
  await press('t');
  await frames(2, 80);
  assert.equal(await power(), '82');
  assert.equal(await size(), '55');
  await moveSlider('power', 1);
  await moveSlider('size', 0.84);
  assert.equal(await power(), '100');
  assert(Math.abs(Number(await size()) - 84) <= 2);
  await page.keyboard.down('k');
  await press('ArrowRight');
  await page.keyboard.up('k');
  await frames(2, 80);
  await shot('beam');
  await click('#beam-reset');
  await press('t');
  await frames();
  await click('#drones');
  await frames(2, 80);
  console.log('Drone count', await droneCount());
  await shot('targets');
  assert.equal(await droneCount(), 3);
  await page.keyboard.down('Enter');
  await frames(1, 70);
  await shot('fire');
  await frames(9, 85);
  await shot('hits');
  await frames(4, 85);
  await shot('kill');
  console.log('First hits', await score());
  for (let i = 0; i < 34 && (await score()) !== '3'; i++) await frames(1, 90);
  await page.keyboard.up('Enter');
  console.log('Round', await score());
  await shot('clear');
  assert.equal(await score(), '3');
  assert.equal(await droneCount(), 0);
  await press('c');
  await frames(3);
  await press('0');
  await frames(2, 65);
  await click('#fire');
  await frames(1, 80);
  await shot('seat');
  await frames(4, 80);
  await press('0');
  await frames(1, 90);
  assert.equal(await droneCount(), 0);
  await press('c');
  await press('m');
  await page.evaluate(() => document.querySelector('[data-go=mars]').click());
  await frames(2, 1130);
  await frames();
  await press('l');
  await press('Space');
  await frames(1, 80);
  await frames();
  await press('n');
  await press('t');
  await frames(2, 80);
  await shot('hand');
  assert(await page.locator('#beam-controls.handheld').isVisible());
  await press('t');
  await press('b');
  await frames(14, 80);
  await press('t');
  await frames(1, 80);
  await click('#beam-look');
  await frames(1, 80);
  assert.equal(await page.locator('#beam-look').innerText(), 'Look ahead');
  await page.keyboard.down('k');
  for (let i = 0; i < 4; i++) await press('ArrowUp');
  await page.keyboard.up('k');
  await moveSlider('power', 0.1);
  await moveSlider('size', 0.25);
  await frames(2, 80);
  await shot('dim');
  await moveSlider('power', 1);
  await frames(2, 80);
  await shot('spot');
  await moveSlider('size', 1);
  await frames(2, 80);
  await shot('flood');
  assert.equal(await power(), '100');
  assert.equal(await size(), '100');
  await press(',');
  await press('Shift+,');
  assert.equal(await power(), '95');
  assert.equal(await size(), '95');
  await page.mouse.click(360, 244, { button: 'right' });
  await frames(1, 85);
  await shot('ground');
  await frames(3, 80);
  await shot('impact');
  await press('0');
  await frames(2, 100);
  await shot('fly');
  assert((await droneCount()) > 0, 'No local targets in sight');
  await click('.drone:visible');
  await frames(5, 80);
  assert.equal(await page.locator('.drone[data-hp="2"]').count(), 1, 'Tap damage');
  await press('Escape');
  await frames();
  assert.equal(await droneCount(), 0);
  await page.reload();
  await page.waitForFunction(() => window.booted(), null, { polling: 150 });
  await frames();
  assert.equal(await power(), '95');
  assert.equal(await size(), '95');
  assert(!(await page.locator('#beam-controls').isVisible()));
  assert.deepEqual(errors, []);
  console.log(
    'PASS | Beam sliders, keyboard, guided shooting, destruction, cockpit, handheld and local flight',
  );
} finally {
  await browser.close();
}
