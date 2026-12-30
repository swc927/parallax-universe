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
  await press('l');
  await frames(10, 150);
  const high = parseFloat(await read('#altitude'));
  console.log('Altitude', high);
  assert(high > 220);
  await shot('high');
  await frames(11, 150);
  const middle = parseFloat(await read('#altitude'));
  assert(middle < high && middle > 20);
  await shot('braking');
  await frames(12, 150);
  const low = parseFloat(await read('#altitude'));
  assert(low < middle && low > 0);
  await shot('approach');
  const pad = await frames(13, 150);
  assert(
    pad.mode.includes('landed') && !pad.mode.includes('flying') && !pad.mode.includes('entering'),
  );
  await shot('touchdown');
  console.log('Descent', high, middle, low, pad.mode);
  await press('b');
  await frames(9, 80);
  const impact = () => page.locator('#arsenal').getAttribute('data-impact');
  for (const [x, y, kind] of [
    [440, 188, 'water'],
    [466, 455, 'ground'],
  ]) {
    await page.mouse.click(x, y);
    await frames(7, 80);
    console.log('Click', x, y, await impact());
    await shot('tap-' + kind);
    assert.equal(await impact(), kind);
  }
  await press('m');
  await page.evaluate(() => document.querySelector('[data-go=mars]').click());
  await frames(2, 1120);
  await frames();
  await press('l');
  await frames(7, 160);
  await shot('mars-descent');
  await click('#skip-descent');
  assert.match((await frames()).mode, /landed/);
  await shot('mars');
  await press('b');
  await frames(9, 80);
  await press('t');
  await frames(2, 80);
  await shot('acquire');
  // Select the Dune strider walking to the left of the pad. A primary click
  // in beam mode must never fire or begin lifting on its own.
  await page.mouse.click(322, 373);
  await frames(6, 80);
  await shot('selected');
  console.log('Selected', await read('#subject b'), await read('#subject small'));
  assert.equal(await read('#subject b'), 'Dune strider');
  assert.match(await read('#subject small'), /in focus/i);
  assert.equal(await impact(), null);
  // The group shortcut includes targets outside the spotlight. Cancelling
  // must leave every actor available for the subsequent precision pickup.
  const count = Number(await read('#absorb span'));
  assert(count > 12);
  await press('Shift+t');
  await frames(5, 80);
  assert.match(await read('#subject small'), /lifting/i);
  await press('t');
  await frames(2, 80);
  assert(await page.locator('#recovery').isHidden());
  assert.equal(await page.evaluate(() => localStorage.getItem('parallax-life-v2')), null);
  await press('t');
  await frames(2, 80);
  await click('#next-subject');
  await frames(6, 80);
  await shot('focus');
  const name = await read('#subject b');
  console.log('Focus', name, await read('#subject small'));
  assert.equal(name, 'Dune strider');
  assert(await page.locator('#absorb-one').isEnabled());
  await click('#absorb-one');
  await frames(10, 80);
  await shot('lift');
  assert.match(await read('#subject small'), /lifting/i);
  await frames(30, 80);
  await shot('aboard');
  await press('j');
  await shot('cargo');
  const cargo = await read('#cargo');
  console.log('Cargo', cargo);
  assert(cargo.includes(name + ' × 1'));
  await click('#visit');
  await frames(4, 80);
  assert.equal(await read('#bay-title'), name);
  await shot('living-passenger');
  await press('Escape');
  await page.setViewportSize({ width: 390, height: 844 });
  await frames(3, 80);
  await shot('phone');
  await click('#next-subject');
  await frames(4, 80);
  await shot('phone-target');
  assert(await page.locator('#absorb').isEnabled());
  assert.deepEqual(errors, []);
  await page.setViewportSize({ width: 880, height: 550 });
  await press('m');
  await page.locator('[data-go=moon]').evaluate((el) => el.click());
  await frames(2, 1120);
  await frames();
  await press('l');
  await press('Space');
  await frames(2, 80);
  await click('#habitat-open');
  await frames(2, 80);
  assert.equal(await read('#bay-title'), name);
  await click('#bay-release');
  await frames(42, 80);
  assert.match(await read('#bay-source'), /life support/i);
  await shot('moon-release');
  await click('#bay-exit');
  await frames();
  await press('j');
  assert.match(await read('#field-log'), /Dune strider/);
  assert.doesNotMatch(await read('#cargo'), /Dune strider/);
  await press('Escape');
  await press('b');
  await frames(9, 80);
  await press('t');
  await frames(2, 80);
  const all = Number(await read('#absorb span'));
  assert(all > 12);
  await shot('sweep');
  await click('#absorb');
  await frames(16, 80);
  assert.equal(await read('#subject b'), 'Area sweep');
  await shot('group');
  await frames(20, 80);
  await press('j');
  const manifest = await read('#cargo');
  console.log('Group size', all, manifest);
  assert.match(manifest, /Pearlback mite/);
  assert.match(manifest, /Dune strider/);
  assert.match(manifest, /Explorer/);
  assert.match(manifest, /Stone/);
  assert.match(manifest, /Survey probe|Supply case|Sample flask|Solar sensor|Crystal cluster/);
  const totals = [...manifest.matchAll(/× (\d+)/g)].reduce((n, m) => n + Number(m[1]), 0);
  assert.equal(totals, all);
  assert.equal(await page.locator('#field-log').count(), 0);
  await shot('manifest');
  assert.deepEqual(errors, []);
  console.log(
    'PASS continuous landing, click shots, skip, target, lift, habitat, lunar release, group recapture and manifest',
  );
} finally {
  await browser.close();
}
