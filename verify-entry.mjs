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
        finished: document.querySelector('#jump').hidden,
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
  const read = (sel) => page.locator(sel).first().innerText();
  await page.goto(file.href);
  await page.waitForFunction(() => window.booted(), null, { polling: 150 });
  let state = await frames();

  console.log('Booted');
  const jump = async (id) => {
    await press('m');
    await page.evaluate((id) => document.querySelector('[data-go=' + id + ']').click(), id);
    await frames(2, 1120);
    return frames();
  };
  const until = async (check, n, ms = 250) => {
    for (let i = 0; i < n; i++) {
      const frame = await frames(1, ms);
      if (check(frame)) return frame;
    }
    assert.fail('Expected flight state within ' + n + ' frames ' + JSON.stringify(await frames()));
  };
  const has = (mode) => (f) => f.mode.includes(mode);
  const contact = async (name) => {
    const at = await until(has('entering'), 32);
    assert.equal(at.world, name);
    console.log('Contact', name, at.alt);
    await page.keyboard.up('w');
    await page.keyboard.up('Shift');
    await shot(name + '-contact');
    const descending = await until(has('landed'), 10, 120);
    assert.match(descending.mode, /flying/);
    assert(!descending.finished, 'Contact should lead to an airborne approach');
    await frames(5, 120);
    await shot(name + '-entry');
    const approach = await frames(12, 160);
    assert.match(approach.mode, /flying/);
    assert(!approach.finished, 'Descent cut short');
    await shot(name + '-approach');
    const parked = await until((s) => s.finished && !s.mode.includes('flying'), 36, 160);
    assert.doesNotMatch(parked.mode, /entering/);
    console.log('Landed', name, await read('#class'), await read('#coordinates'));
    await shot(name + '-landed');
  };
  await jump('moon');
  await shot('moon');
  await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  await contact('Moon');
  await press('b');
  await frames(9, 80);
  await page.keyboard.down('q');
  await until((s) => !s.mode.includes('flying'), 40, 80);
  await page.keyboard.up('q');
  await jump('mars');
  const { width, height } = page.viewportSize();
  await page.mouse.click(width * 0.65, height * 0.52);
  state = await frames(2, 200);
  assert.equal(state.next, 'Brake');
  await press('Space');
  state = await frames(1, 240);
  assert.equal(parseFloat(state.speed), 0);
  await page.mouse.click(width * 0.65, height * 0.52);
  await page.keyboard.down('Shift');
  await contact('Mars');
  await press('b');
  await frames(10, 80);
  await shot('mars-wash');
  await jump('jupiter');
  await press('c');
  await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  await contact('Jupiter');
  assert.match((await frames()).mode, /seated/);
  // Direct sun and skylight must survive the first reflection refresh on
  // takeoff. A broken probe darkens all the lit geometry, even at noon.
  await press('c');
  await jump('earth');
  await press('u');
  await click('[data-era=song]');
  await press('Space');
  await frames(1, 80);
  await frames(1, 160);
  await press('b');
  await page.keyboard.down('w');
  await frames(7, 1000 / 12);
  await page.keyboard.up('w');
  await shot('song-takeoff');
  const capture = await page.screenshot({ type: 'png' });
  const lit = await page.evaluate(async (encoded) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + encoded;
    await image.decode();
    const c = document.createElement('canvas');
    c.width = 80;
    c.height = 24;
    const g = c.getContext('2d');
    const { width: w, height: h } = image;
    g.drawImage(image, 0.2 * w, 0.56 * h, 0.6 * w, 0.3 * h, 0, 0, 80, 24);
    const pixels = g.getImageData(0, 0, 80, 24).data;
    let n = 0;
    for (let i = 0; i < pixels.length; i += 4)
      if (pixels[i] + pixels[i + 1] + pixels[i + 2] > 65) n++;
    return n / (80 * 24);
  }, capture.toString('base64'));
  assert(lit > 0.58, 'Daylight lost during waterfront flyover, lit fraction ' + lit);
  console.log('Daylight after takeoff', Math.round(lit * 100) + '% of sample');
  assert.deepEqual(errors, []);
  console.log(
    'PASS | Direct approach, throttle, mouse, brake, surface landing, cockpit, platform and daylight',
  );
} finally {
  await browser.close();
}
