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
    viewport: { width: 880, height: 550 },
    reducedMotion: 'no-preference',
    hasTouch: true,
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
  await page.goto(file.href);
  await page.waitForFunction(() => window.booted(), null, { polling: 150 });
  await frames();
  async function enter() {
    await press('Space');
    await frames(1, 80);
    const landed = await frames();
    assert(landed.mode.includes('landed'));
    await press('b');
    const view = await frames(9, 80);
    assert(view.mode.includes('flying'));
  }
  const impact = () => page.locator('#arsenal').getAttribute('data-impact');
  const shoot = async (x, y, expected) => {
    const previous = await impact();
    await page.mouse.click(x, y, { button: 'right' });
    await frames(1, 80);
    assert.equal(await impact(), previous, 'Pulse damage must wait for arrival');
    await frames(6, 80);
    console.log('Shot', x, y, await impact());
    await shot(expected);
    assert.equal(await impact(), expected);
  };
  await press('l');
  await enter();
  await shot('lake');
  await shoot(440, 188, 'water');
  await shoot(466, 455, 'ground');
  await frames(4, 80);
  await shot('crater');
  await press('u');
  await page.locator('[data-era=tang]').evaluate((el) => el.click());
  await enter();
  await shot('pagoda');
  assert.equal(await impact(), null, 'clear prior impacts on era change');
  await shoot(440, 125, 'building');
  await frames(12, 80);
  await shot('collapse');
  await frames(29, 80);
  await shot('rubble');
  await press('c');
  await frames(2, 80);
  await press('Enter');
  await frames(6, 80);
  await shot('seat');
  assert.deepEqual(errors, []);
  console.log(
    'PASS portable game, timed impacts, water, ground, era change, building, cockpit fire',
  );
} finally {
  await browser.close();
}
