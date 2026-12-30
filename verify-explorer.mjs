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
  const read = (sel) => page.locator(sel).first().innerText();
  await page.goto(file.href);
  await page.waitForFunction(() => window.booted(), null, { polling: 150 });
  let state = await frames();

  console.log('Booted');
  await shot('orbit');
  const target = await page.locator('#bearing').getAttribute('data-target');
  await click('#bearing');
  state = await frames(3);
  assert.match(state.mode, /guiding/);
  assert.equal(await page.locator('#route').getAttribute('data-to'), target);
  await shot('transit');
  state = await frames(27);
  assert.doesNotMatch(state.mode, /guiding/);
  assert.equal(state.world, 'Moon');
  console.log('Bearing followed to Moon');
  await page.mouse.move(475, 410);
  await page.mouse.wheel(0, 300);
  await page.waitForFunction(() => !document.querySelector('#overview').hidden, null, {
    polling: 50,
    timeout: 15000,
  });
  await frames(3);
  await shot('map');
  if (folder) {
    await click('.map-switch button:nth-child(2)');
    await frames(2);
    await shot('far');
    await click('.map-switch button:first-child');
    await frames(2);
    await page.setViewportSize({ width: 390, height: 844 });
    await frames(2);
    await shot('phone-map');
    await page.setViewportSize({ width: 844, height: 390 });
    await frames(2);
    await shot('landscape');
    await page.setViewportSize({ width: 1200, height: 750 });
    await frames(2);
  }
  await click('[data-fly=mars]');
  state = await frames(3);
  assert.match(state.mode, /guiding/);
  assert.equal(state.world, 'Mars');
  await page.keyboard.down('Shift');
  state = await frames(21);
  await page.keyboard.up('Shift');
  assert.doesNotMatch(state.mode, /guiding/);
  assert.equal(state.world, 'Mars');
  assert.equal(parseFloat(state.speed), 0);
  console.log('Zoom and map course to Mars');
  await click('#zoom-out');
  await frames(4);
  await click('[data-fly=earth]');
  state = await frames(40);
  assert.equal(state.world, 'Earth');
  assert.doesNotMatch(state.mode, /guiding/);
  await press('l');
  await press('Space');
  await frames(1, 80);
  await frames();
  await shot('shore');
  await click('#globe-entry');
  state = await frames(11, 80);
  assert.match(state.mode, /globe/);
  await shot('planet');
  console.log('Globe', await read('#gl-position'));
  const start = await read('#gl-position');
  const vp = page.viewportSize();
  await page.mouse.click(vp.width * 0.57, vp.height * 0.45);
  await frames(2, 80);
  assert.equal(await page.locator('#gl-stop').isVisible(), true);
  await shot('target');
  await press('Space');
  await frames(1, 80);
  assert.equal(await page.locator('#gl-stop').isVisible(), false);
  await press('t');
  await frames();
  await press('t');
  await frames();
  assert.equal(await page.locator('#planet-view').isVisible(), true);

  await page.keyboard.down('w');
  await page.keyboard.down('Shift');
  await frames(13, 80);
  await page.keyboard.up('w');
  await page.keyboard.up('Shift');
  await press('Space');
  await frames(2, 80);
  assert.notEqual(start, await read('#gl-position'));
  await shot('flying');
  console.log('New position', await read('#gl-position'));
  await click('#gl-descend');
  state = await frames(2, 80);
  assert.doesNotMatch(state.mode, /globe/);
  assert.match(state.mode, /flying/);
  assert.notEqual(state.pad, '0 m from pad');
  await shot('remote');
  console.log('Remote', state.pad, await read('#coordinates'), await read('#class'));
  await press('n');
  await press('t');
  await frames(2, 80);
  await shot('down');
  await page.keyboard.down('k');
  for (let i = 0; i < 4; i++) await press('ArrowRight');
  await page.keyboard.up('k');
  state = await frames(2, 80);
  assert.equal(state.beam, 'true');
  assert.notEqual(await read('#beam-toggle output'), '0°');
  await shot('aim');
  await click('#beam-reset');
  await frames();
  assert.equal(await read('#beam-toggle output'), '0°');
  await press('t');
  await press('g');
  await frames(10, 80);
  await click('#gl-home');
  await frames(68, 80);
  await shot('home');
  console.log('Heading home', await read('#gl-position'));
  await press('g');
  state = await frames(2, 80);
  console.log(state.pad);
  assert.equal(state.pad, '0 m from pad');
  await press('r');
  state = await frames();
  assert.doesNotMatch(state.mode, /flying/);
  await press('b');
  await press(']');
  await page.keyboard.down('Shift');
  await page.keyboard.down('e');
  state = await frames(73, 80);
  await page.keyboard.up('e');
  await page.keyboard.up('Shift');
  assert.match(state.mode, /globe/);
  await press('q');
  state = await frames(2, 80);
  assert.match(state.mode, /flying/);
  assert.doesNotMatch(state.mode, /globe/);
  await press('r');
  state = await frames();

  assert.doesNotMatch(state.mode, /flying/);
  assert.equal(state.pad, '0 m from pad');
  console.log('PASS | Click-to-fly, map zoom, globe, remote descent, aim and home');
} finally {
  await browser.close();
}
