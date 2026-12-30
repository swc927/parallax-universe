// Test the exported game through visible controls. Run after npm run build.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { eras } from './src/eras.js';

const file = pathToFileURL(resolve(process.argv[2] || 'dist/index.html'));
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const errors = [];
try {
  const p = await browser.newPage({
    viewport: { width: 960, height: 600 },
    reducedMotion: 'reduce',
  });
  p.setDefaultTimeout(120000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error' || /INVALID_OPERATION|CONTEXT_LOST/.test(m.text()))
      errors.push(m.text().slice(0, 480));
  });
  const click = (s) => p.locator(s).click(),
    key = (k) => p.keyboard.press(k),
    read = (s) => p.locator(s).textContent();
  const wait = (s) => p.locator(s).waitFor({ state: 'visible' });
  const arrive = async () => {
    await p.locator('#jump').waitFor({ state: 'hidden' });
    await wait('body.landed #era-inline');
    assert.deepEqual(errors, []);
  };
  await p.goto(file.href);
  await p.locator('#loading').waitFor({ state: 'hidden' });
  console.log('Earth orbit');
  await click('#planner');
  await click('[data-track="trappiste"]');
  await wait('#bearing[data-target="trappiste"]');
  assert.match(await read('#bearing span'), /TRAPPIST-1 system/);
  assert.match(await read('#bearing small'), /Locked · 0°/);
  console.log('Locked onto TRAPPIST-1 e');
  await key('g');
  await click('[data-a=release]');
  await key('r');
  await key('c');
  for (const [idx, name] of [
    'Vesper',
    'Kestrel',
    'Halo',
    'Aurora',
    'Peregrine',
    'Nomad',
  ].entries()) {
    await key(String(idx + 1));
    assert.equal(await read('#craft strong'), name);
    await wait('body.seated [data-deck=cruise]');
  }
  console.log('Six cockpit changes');
  await key('4');
  await key('c');
  for (const era of eras) {
    await click('#era-inline');
    assert.equal(await p.locator('[data-era]').count(), 8);
    await click('[data-era="' + era.id + '"]');
    await arrive();
    console.log('Arrived', era.name);
    assert.match(await read('#class'), new RegExp(era.name));
    if (era.id === 'lake') {
      await click('#actions [data-a=low]');
      await wait('body.flying #speed');
      await p.waitForFunction(
        () =>
          parseFloat(document.querySelector('#alt').textContent) > 5.8 &&
          document.querySelector('#speed').textContent === '0.0 m/s',
      );
      await p.keyboard.down('d');
      await p.waitForFunction(() => parseFloat(document.querySelector('#speed').textContent) > 0);
      await p.keyboard.up('d');
      await key('Space');
      await p.waitForFunction(() => parseFloat(document.querySelector('#speed').textContent) === 0);
      assert.match(await read('#speed'), /m\/s/);
      await key('c');
      await click('[data-deck=low]');
      await wait('body.landed.seated:not(.flying) [data-deck=exit]');
      await click('[data-deck=exit]');
      await wait('#era-inline');
      await key('b');
      await wait('body.flying #speed');
      await key('r');
      await wait('body.landed:not(.flying) #era-inline');
    }
    if (era.id === 'song') {
      await key('b');
      await key('c');
      await wait('body.flying.seated [data-deck=home]');
      await click('[data-deck=home]');
      await wait('[data-deck=exit]');
      await key('c');
    }
    console.log(era.name, 'visited');
  }
  await key('l');
  await wait('body:not(.landed) #bearing');
  await p.locator('#jump').waitFor({ state: 'hidden' });
  assert.deepEqual(errors, []);
  console.log(
    'PASS | Course lock, fleet, eight Earth scenes, local movement, braking, touchdown, return to pad and orbit',
  );
} finally {
  await browser.close();
}
