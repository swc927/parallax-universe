// Run after npm run build, or pass the path to the standalone HTML release.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const input = pathToFileURL(resolve(process.argv[2] || 'dist/index.html'));
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const errors = [];
async function open(viewport, hasTouch = false) {
  const page = await browser.newPage({ viewport, hasTouch, reducedMotion: 'reduce' });
  page.setDefaultTimeout(90000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || /INVALID_OPERATION|CONTEXT_LOST/.test(m.text()))
      errors.push(m.text().slice(0, 900));
  });
  await page.goto(input.href);
  await page.locator('#loading').waitFor({ state: 'hidden' });
  return page;
}

const deck = (name) => '[data-deck="' + name + '"]';
const moving = (page, expected) =>
  page.waitForFunction((on) => {
    const speed = parseFloat(document.querySelector('#speed').textContent);
    return on ? speed > 0 : speed === 0;
  }, expected);
try {
  const p = await open({ width: 1280, height: 800 });
  const press = (key) => p.keyboard.press(key);
  const click = (name) => p.locator(deck(name)).click();
  const cruise = (on) => p.locator(deck('cruise') + '[aria-pressed="' + on + '"]').waitFor();
  const ready = async () => {
    await p.locator('#jump').waitFor({ state: 'hidden' });
    await p.locator('body.seated ' + deck('cruise')).waitFor();
  };
  await press('c');
  await ready();
  for (const [key, model] of [
    ['2', 'Kestrel'],
    ['3', 'Halo'],
    ['1', 'Vesper'],
  ]) {
    await press(key);
    assert.equal(await p.locator('#craft strong').textContent(), model);
    await ready();
  }
  for (const ctl of ['dim', 'audio', 'boost']) {
    await click(ctl);
    await p.locator(deck(ctl) + '[aria-pressed="true"]').waitFor();
    await click(ctl);
    await p.locator(deck(ctl) + '[aria-pressed="false"]').waitFor();
  }
  await click('help');
  assert.equal(await p.locator('#panelname').textContent(), 'Flight manual');
  await press('Escape');
  await click('skyrate');
  await p.waitForFunction(() => document.querySelector('#skyRate').textContent === 'Paused');
  await click('hangar');
  await p.locator('[data-model="0"]').click();
  await click('plus');
  assert.equal(await p.locator('#notice').textContent(), 'Flight speed ×2');
  // Reduce thrust for the approach so the test won't hit the clearance limit.
  for (let i = 0; i < 4; i++) await click('minus');
  assert.equal(await p.locator('#notice').textContent(), 'Flight speed ×0.125');
  await p.mouse.move(270, 340);
  await p.mouse.down();
  await p.mouse.move(1030, 340);
  await p.mouse.up();
  await click('align');
  const altitude = await p
    .locator('#alt')
    .evaluate((el) => parseFloat(el.textContent.replaceAll(',', '')));
  await cruise(false);
  async function drag(axis, dx, dy) {
    const region = await p.locator('[data-axis="' + axis + '"]').boundingBox();
    const x = region.x + region.width / 2,
      y = region.y + region.height / 2;
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + dx, y + dy);
  }
  await drag('throttle', 0, 55);
  await moving(p, true);
  await p.waitForFunction(
    (old) => parseFloat(document.querySelector('#alt').textContent.replaceAll(',', '')) > old,
    altitude,
  );
  await p.mouse.up();
  await click('brake');
  await moving(p, false);
  await click('cruise');
  await cruise(true);
  await moving(p, true);
  await p.waitForFunction(
    (old) => parseFloat(document.querySelector('#alt').textContent.replaceAll(',', '')) < old,
    altitude,
  );
  await drag('steer', 31, 0);
  await p.waitForTimeout(320);
  await p.mouse.up();
  await cruise(true);
  await click('brake');
  await cruise(false);
  await moving(p, false);
  await click('orbit');
  await moving(p, true);
  await press('Space');
  await moving(p, false);
  await click('atlas');
  await p.locator('[data-go=sun]').click();
  await ready();
  assert.equal(await p.locator('#world').textContent(), 'Sun');
  assert(await p.locator(deck('land')).isHidden());
  await click('info');
  assert.equal(await p.locator('#panelname').textContent(), 'Sun');
  await press('Escape');
  await click('atlas');
  await p.locator('[data-go=moon]').click();
  await ready();
  await click('land');
  await p.locator('body.landed').waitFor({ state: 'attached' });
  await p.locator('#jump').waitFor({ state: 'hidden' });
  assert(await p.locator(deck('cruise')).isHidden());
  assert(await p.locator(deck('weather')).isHidden());
  await click('day');
  await click('torch');
  await p.locator(deck('torch') + '[aria-pressed="true"]').waitFor();
  await click('right');
  await click('front');
  await click('exit');
  assert((await p.locator('body.seated').count()) === 0);
  await p.locator('#actions [data-a=seat]').click();
  await click('lift');
  await ready();
  assert.equal(await p.locator('#world').textContent(), 'Moon');
  await press('c');
  await p.locator('body.seated').waitFor({ state: 'detached' });
  await p.close();

  const phone = await open({ width: 390, height: 844 }, true);
  await phone.locator('[data-a=camera]').tap();
  await phone.locator(deck('orbit')).tap();
  await moving(phone, true);
  await phone.locator(deck('brake')).tap();
  await moving(phone, false);
  await phone.locator(deck('land')).tap();
  await phone.locator('#jump').waitFor({ state: 'hidden' });
  await phone.locator(deck('weather')).tap();
  await phone.locator(deck('weather') + '[aria-pressed="true"]').waitFor();
  await phone.locator(deck('lift')).tap();
  await phone.locator('#jump').waitFor({ state: 'hidden' });
  await phone.locator(deck('camera')).tap();
  await phone.locator('body.seated').waitFor({ state: 'detached' });
  assert.deepEqual(errors, []);
  console.log(
    'PASS | Three cockpits, stick, throttle, brake, orbit, overhead panel, atlas, Moon EVA and touch landing on Earth',
  );
} finally {
  await browser.close();
}
