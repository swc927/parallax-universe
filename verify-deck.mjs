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
    viewport: { width: 960, height: 600 },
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
  async function midpoint(sel) {
    const rect = await page.locator(sel).boundingBox();
    assert(rect?.width > 0, sel + ' invisible');
    const x = rect.x + rect.width / 2,
      y = rect.y + rect.height / 2;
    const target = await page.evaluate(
      ([x, y]) => document.elementFromPoint(x, y)?.closest('button')?.id,
      [x, y],
    );
    assert.equal('#' + target, sel, 'Control obscured');
    return [x, y];
  }
  async function click(sel) {
    await page.mouse.click(...(await midpoint(sel)));
  }
  async function tap(sel) {
    await page.touchscreen.tap(...(await midpoint(sel)));
    await frames(3, 80);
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
    assert.match((await frames(2, 80)).mode, /landed/);
  };
  const selected = (sel) => page.locator(sel).getAttribute('aria-pressed');
  // Playwright creates a fresh profile. No cargo ledger is injected.
  assert.equal(await ledger(), null);
  await travel('mars');
  await press('b');
  await frames(9, 80);
  await press('t');
  await frames(2, 80);
  const expected = Number(await read('#absorb span'));
  assert(expected > 12);
  await click('#absorb');
  await frames(12, 80);
  await shot('mars-sweep');
  await frames(25, 80);
  const prior = await ledger();
  assert(prior);
  const people = prior.entries.filter((o) => o.person);
  assert(people.length >= 2);
  assert(
    people.every(
      (o) => o.label === 'Explorer' && o.origin === 'mars' && Number.isInteger(o.look) && !o.place,
    ),
  );
  assert(prior.entries.some((o) => o.label === 'Dune strider' && !o.person));
  assert(prior.stones > 0 && Object.keys(prior.counts).length > 0);
  assert.equal(
    prior.entries.length + prior.stones + Object.values(prior.counts).reduce((a, b) => a + b, 0),
    expected,
  );
  console.log(
    'Collected',
    expected,
    'including',
    people.length,
    'people and',
    prior.entries.length - people.length,
    'animals',
  );
  await press('Shift+h');
  await frames(3, 80);
  await shot('passengers');
  assert.equal(await selected('#bay-people'), 'true');
  assert.equal(await read('#bay-title'), 'Explorer');
  assert.match(await read('#bay-action'), /walking/i);
  const initial = await read('#bay-source');
  await page.keyboard.down('w');
  await frames(10, 80);
  await page.keyboard.up('w');
  await shot('walk');
  await press('f');
  await frames(8, 80);
  assert.equal(await selected('#bay-focus'), 'true');
  await shot('focused');
  await click('#bay-next');
  await frames(3, 80);
  assert.notEqual(await read('#bay-source'), initial);
  await click('#bay-wildlife');
  await frames(3, 80);
  await shot('wildlife');
  assert.equal(await selected('#bay-wildlife'), 'true');
  assert.equal(await read('#bay-title'), 'Dune strider');
  await click('#bay-cargo');
  await frames(3, 80);
  await shot('cargo');
  assert.equal(await selected('#bay-cargo'), 'true');
  const sample = await read('#bay-title');
  assert(['Stone', ...Object.keys(prior.counts)].includes(sample), sample);
  await click('#bay-people');
  await frames(3, 80);
  assert.equal(await read('#bay-title'), 'Explorer');
  await page.setViewportSize({ width: 390, height: 844 });
  await frames(3, 80);
  await shot('phone-people');
  for (const id of ['release', 'release-all', 'prev', 'next', 'exit', 'focus'])
    await midpoint('#bay-' + id);
  await tap('#bay-focus');
  assert.equal(await selected('#bay-focus'), 'true');
  await shot('phone-focus');
  await tap('#bay-wildlife');
  assert.equal(await read('#bay-title'), 'Dune strider');
  await tap('#bay-cargo');
  assert.equal(await read('#bay-title'), sample);
  await shot('phone-cargo');
  await tap('#bay-people');
  assert.equal(await read('#bay-title'), 'Explorer');
  await page.setViewportSize({ width: 960, height: 600 });
  await frames(2, 80);
  await press('Escape');
  await frames();
  console.log('Switched decks, viewed', sample, 'and returned to ship');
  await travel('moon');
  await press('Shift+h');
  await frames(3, 80);
  await shot('choose');
  assert.equal(await selected('#bay-people'), 'true');
  assert.equal(await read('#bay-release-all'), 'Release all · ' + prior.entries.length);
  await click('#bay-release-all');
  await frames(21, 80);
  await shot('transport');
  await frames(39, 80);
  await shot('release');
  const moved = await ledger();
  assert.deepEqual(moved.counts, prior.counts);
  assert.equal(moved.stones, prior.stones);
  assert.deepEqual(
    moved.entries.map((o) => ({ ...o, place: null })),
    prior.entries,
  );
  assert(moved.entries.every((o) => o.place?.world === 'moon'));
  assert(moved.entries.filter((o) => o.label === 'Explorer').every((o) => o.person === true));
  assert.match(await read('#bay-heading'), /released/);
  const first = await read('#bay-title');
  assert.match(first, /Explorer/);
  await press('f');
  await frames(8, 80);
  assert.equal(await selected('#bay-focus'), 'true');
  assert.equal(await read('#bay-title'), first);
  assert.match(await read('#bay-source'), /Following/i);
  assert.match(await read('#bay-action'), /low.gravity|bound|balanc/i);
  await shot('follow-person');
  await click('#bay-next');
  await frames(5, 80);
  assert.notEqual(await read('#bay-title'), first);
  assert.match(await read('#bay-source'), /Following/i);
  await shot('follow');
  console.log(
    'Released',
    moved.entries.length,
    'on the Moon and followed',
    await read('#bay-title'),
    await read('#bay-action'),
  );
  await press('Escape');
  await frames();
  await page.reload();
  await page.waitForFunction(() => window.booted(), null, { polling: 150 });
  await frames();
  await travel('moon');
  await press('j');
  await shot('manifest');
  assert.match(await read('#field-log'), /Explorer/);
  assert.doesNotMatch(await read('#cargo'), /Explorer|Dune strider/);
  assert((await read('#cargo')).includes(sample));
  assert.deepEqual((await ledger()).entries, moved.entries);
  await page.locator('[data-watch="' + people[0].id + '"]').evaluate((o) => o.click());
  await frames(5, 80);
  assert.equal(await read('#bay-title'), 'Explorer');
  assert.match(await read('#bay-source'), /life support/i);
  await shot('revisit');
  assert.deepEqual(errors, []);
  console.log(
    'PASS Mars sweep, walking on deck, phone controls, focus, people, wildlife, cargo, release all, Moon follow and revisit',
  );
} finally {
  await browser.close();
}
