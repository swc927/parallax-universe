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

  await shot('space');
  await press('l');
  await press('Space');
  await frames(1, 80);
  const landing = await frames();
  console.log('Landing', landing.mode, landing.world);
  assert(landing.mode.includes('landed'));
  const ground = page.locator('#site [data-a="weather"]');
  const label = () => page.locator('#air-mode').innerText();
  assert.match(await ground.innerText(), /Clear/i);
  await shot('calm');
  await press('y');
  await frames(3, 80);
  assert.match(await ground.innerText(), /Rain/i);
  await shot('rain');
  await click('#site [data-a=weather]');
  await frames(3, 80);
  assert.match(await ground.innerText(), /Snow/i);
  await shot('snow');
  await press('b');
  await frames(14, 80);
  assert.match(await label(), /Snow/i);
  await shot('hover');
  await click('#air-mode');
  await frames(2, 80);
  assert.match(await label(), /Clear/i);
  await page.keyboard.down('q');
  await frames(4, 80);
  await page.keyboard.up('q');
  await page.keyboard.down('w');
  for (const name of ['trail', 'shore', 'wake']) {
    const status = await frames(10, 80);
    console.log(name, status.pad, status.alt, status.speed);
    await shot(name);
  }
  await page.keyboard.up('w');
  await press('Space');
  await frames(4, 80);
  await shot('brake');
  await press('c');
  await press('y');
  await frames(3, 80);
  assert.match(await label(), /Rain/i);
  await shot('cockpit');
  await page.setViewportSize({ width: 390, height: 844 });
  await frames(2, 80);
  await page.locator('#air-mode').tap({ timeout: 14000 });
  await frames(2, 80);
  assert.match(await label(), /Snow/i);
  await shot('touch');
  await press('c');
  await frames(2, 80);
  await page.locator('#air-mode').tap({ timeout: 14000 });
  await frames(2, 80);
  assert.match(await label(), /Clear/i);
  await shot('phone');
  assert.deepEqual(errors, []);
  console.log(
    'PASS changing weather on foot, in flight and in the cockpit, low flyby, hover and braking',
  );
} finally {
  await browser.close();
}
