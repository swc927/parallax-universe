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
    viewport: { width: 960, height: 600 },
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
    if (!localStorage.getItem('parallax-life-v2'))
      localStorage.setItem(
        'parallax-cargo-v1',
        JSON.stringify([
          ['Yutyrannus', 1],
          ['Dune strider', 1],
          ['Lake bird', 1],
          ['Stone', 2],
        ]),
      );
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
  const ledger = () => page.evaluate(() => JSON.parse(localStorage.getItem('parallax-life-v2')));
  const travel = async (id) => {
    await press('m');
    await page.locator('[data-go=' + id + ']').evaluate((el) => el.click());
    await frames(2, 1120);
    await frames();
    await press('l');
    await press('Space');
    await frames(2, 80);
  };
  await press('Shift+h');
  await frames(3, 80);
  await shot('inside');
  assert.equal(await read('#bay-title'), 'Yutyrannus');
  await page.keyboard.down('d');
  await frames(14, 80);
  await page.keyboard.up('d');
  await shot('walk');
  await click('#bay-next');
  await frames(4, 80);
  await shot('strider');
  assert.equal(await read('#bay-title'), 'Dune strider');
  await click('#bay-focus');
  await frames(9, 80);
  await shot('close');
  await click('#bay-prev');
  await frames();
  assert.equal(await read('#bay-release'), 'Choose world');
  await press('Escape');
  await frames();
  console.log('Walked and changed occupants');
  await travel('mars');
  await shot('mars');
  await click('#habitat-open');
  await frames(4, 80);
  await shot('aboard');
  assert.equal(await read('#bay-title'), 'Yutyrannus');
  await click('#bay-release');
  await frames(19, 80);
  await shot('transport');
  console.log('Transport', await read('#bay-action'));
  const deployed = await ledger();
  assert.equal(deployed.entries[0].place?.world, 'mars');
  assert.equal(deployed.stones, 2);
  await frames(29, 80);
  await shot('arrival');
  await frames(34, 80);
  await shot('reaction');
  const reaction = await read('#bay-action');
  console.log('Adapted', reaction);
  assert.match(await read('#bay-source'), /life support/i);
  assert.doesNotMatch(reaction, /Transporting|Surveying/);
  await click('#bay-exit');
  await frames(2, 80);
  await press('j');
  await shot('log');
  assert.match(await read('#field-log'), /Yutyrannus/);
  assert.doesNotMatch(await read('#cargo'), /Yutyrannus/);
  await press('Escape');
  await page.reload();
  await page.waitForFunction(() => window.booted(), null, { polling: 150 });
  await frames();
  await travel('mars');
  await press('j');
  await page
    .locator('[data-watch]')
    .first()
    .evaluate((e) => e.click());
  await frames(5, 80);
  assert.equal(await read('#bay-title'), 'Yutyrannus');
  await shot('returned');
  await press('Escape');
  await frames();
  await page.setViewportSize({ width: 390, height: 844 });
  await press('Shift+h');
  await frames(3, 80);
  await shot('phone');
  assert.equal(await read('#bay-title'), 'Dune strider');
  await click('#bay-next');
  await frames(3, 80);
  assert.equal(await read('#bay-title'), 'Lake bird');
  await click('#bay-exit');
  await frames();
  assert.deepEqual(errors, []);
  console.log(
    'PASS legacy cargo, habitat, walking, switching, release, environmental response, field log, revisit after reload, phone',
  );
} finally {
  await browser.close();
}
