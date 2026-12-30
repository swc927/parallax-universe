import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { catalog } from './src/catalog.js';
import { mkdirSync } from 'node:fs';
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const errors = [];
try {
  const p = await browser.newPage({ viewport: { width: 960, height: 600 }, reducedMotion: 'reduce' });
  p.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('INVALID_OPERATION'))
      errors.push(m.text().slice(0, 1600));
  });
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(60000);
  mkdirSync('dist/checks', { recursive: true });
  const shot = async (name) => {
    await p.screenshot({ path: 'dist/checks/' + name + '.jpg', quality: 89 });
  };
  const key = (k) => p.keyboard.press(k);
  const ready = () => p.waitForSelector('#jump', { state: 'hidden' });
  const click = (sel) => p.locator(sel).first().click();
  await p.goto(new URL('dist/index.html', import.meta.url).href);
  await p.waitForSelector('#loading', { state: 'hidden' });
  const altitude = await p.locator('#alt').textContent();
  await p.keyboard.down('w');
  await p.waitForTimeout(620);
  await p.keyboard.up('w');
  await p.waitForFunction((alt) => document.querySelector('#alt').textContent !== alt, altitude);
  await key('r');
  await key('c');
  assert(await p.locator('#aim').isVisible());
  await key('c');
  await key('h');
  await click('[data-model="1"]');
  assert.equal(await p.locator('#craft strong').textContent(), 'Kestrel');
  await key('m');
  await p.locator('input[type=search]').fill('trappist');
  assert.equal(await p.locator('.card').count(), 2);
  await key('Escape');
  for (const b of catalog) {
    await key('m');
    await click('[data-go="' + b.id + '"]');
    await ready();
    assert.equal(await p.locator('#world').textContent(), b.name);
    await key(String(1 + (b.i % 3)));
    await p.waitForTimeout(520);
    await shot(b.id + '-orbit');
    assert.equal(await p.locator('[data-a=land]').count(), Number(!!b.site));
    if (b.site) {
      await key('l');
      await ready();
      assert.equal(await p.locator('body.landed').count(), 1);
      await shot(b.id + '-land');
      if (b.i > 0) {
        const life = p.locator('[data-a=life]');
        assert.match(await life.innerText(), /on$/i, 'Imagined life starts enabled');
        await life.click();
        assert.match(await life.innerText(), /off$/i);
        await life.click();
        assert.match(await life.innerText(), /on$/i);
      }
      assert.equal(await p.locator('[data-a=weather]').count(), Number(b.weather !== 'Vacuum'));
      if (b.weather !== 'Vacuum') await click('[data-a=weather]');
      await key('n');
      await key('t');
      await p.keyboard.down('d');
      await p.waitForTimeout(250);
      await p.keyboard.up('d');
      if (b.i === 0 || b.i === 4) await shot(b.id + '-night');
      await key('l');
      await ready();
      assert.equal(await p.locator('body.landed').count(), 0);
    }
    if (errors.length) throw Error(errors[0]);
    console.log(b.id, b.site ? 'approach, landing, return' : 'approach');
  }
  await key('j');
  assert.equal(await p.locator('.head small').textContent(), '18 visited · 11 landed');
  await key('Escape');
  await p.setViewportSize({ width: 390, height: 844 });
  await click('[data-a=atlas]');
  await click('[data-go=earth]');
  await ready();
  await shot('phone');
  await click('[data-a=land]');
  await ready();
  await shot('phone-land');
  await click('[data-a=lift]');
  await ready();
  assert.deepEqual(errors, []);
  console.log('PASS | Flight, 18 visits, 11 round trips, mobile and no browser or shader errors');
} finally {
  await browser.close();
}
