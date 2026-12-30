// Run after npm run build. Optional arguments select an exported HTML file and capture directory.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const input = pathToFileURL(resolve(process.argv[2] || 'dist/index.html'));
const output = resolve(process.argv[3] || 'dist/checks/craft');
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const errors = [];
const names = ['Vesper', 'Kestrel', 'Halo'];
try {
  const page = await browser.newPage({
    viewport: { width: 1024, height: 640 },
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(90000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || /INVALID_OPERATION|CONTEXT_LOST/.test(m.text()))
      errors.push(m.text().slice(0, 1200));
  });
  await page.goto(input.href);
  await page.locator('#loading').waitFor({ state: 'hidden' });

  async function capture(label, landed) {
    // Read the composited frame (not the WebGL back buffer). The sample excludes
    // the craft selector, status toast and all other red UI or text.
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
    );
    const image = await page.screenshot({ path: join(output, label + '.png') });
    const result = await page.evaluate(
      async ({ png, landed }) => {
        const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
        const x = Math.floor(bitmap.width * (landed ? 0.32 : 0.25));
        const y = Math.floor(bitmap.height * (landed ? 0.4 : 0.5));
        const w = Math.floor(bitmap.width * 0.37),
          h = Math.floor(bitmap.height * (landed ? 0.31 : 0.28));
        const canvas = new OffscreenCanvas(w, h);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bitmap, -x, -y);
        bitmap.close();
        const buf = ctx.getImageData(0, 0, w, h).data;
        let bright = 0,
          ground = 0,
          first = w,
          last = 0;
        for (let i = 0; i < buf.length; i += 4) {
          const [r, g, b] = [buf[i], buf[i + 1], buf[i + 2]];
          const col = (i / 4) % w,
            row = Math.floor(i / 4 / w);
          // A second patch on the lakeshore below all three hulls, away from the emissive grid.
          if (landed && row + y >= 411) {
            if (row + y < 441 && col + x >= 448 && col + x < 576 && r - Math.max(g, b) > 35) ground++;
            continue;
          }
          if (r < 170 || g > r * 0.55 || b > r * 0.42) continue;
          bright++;
          first = Math.min(first, col);
          last = Math.max(last, col);
        }
        return { bright, ground, spread: Math.max(0, last - first) };
      },
      { png: image.toString('base64'), landed },
    );
    console.log(label, result);
    return result;
  }

  async function checkFleet(stage) {
    for (const [i, name] of names.entries()) {
      await page.keyboard.press(String(i + 1));
      assert.equal(await page.locator('#craft strong').textContent(), name);
      const label = stage + '-' + name;
      const { bright, ground, spread } = await capture(label, stage !== 'flight');
      // Both extent and intensity matter. One tiny status lamp cannot pass alone.
      if (stage !== 'flight' && ground < 200)
        errors.push(label + ' has no visible red light on the ground');
      if (bright < 500 || spread < 150) errors.push(label + ' has no substantial red array');
    }
  }

  // Preview all three hulls without changing the pilot's active selection.
  const preview = page.locator('#inspection');
  const press = (k) => page.keyboard.press(k);
  await press('h');
  await page.locator('[data-a=inspect]').click();
  await preview.waitFor({ state: 'visible' });
  for (const [i, name] of names.entries()) {
    await press(String(i + 1));
    assert.equal(await preview.locator('h2').textContent(), name);
    const result = await capture('hangar-' + name, false);
    if (result.bright < 600) errors.push('Missing visible LEDs in ' + name + ' inspection');
  }
  await page.locator('[data-view=in]').click();
  const zoomed = await page.screenshot();
  await page.mouse.move(370, 420);
  await page.mouse.down();
  await page.mouse.move(690, 215);
  await page.mouse.up();
  await page.waitForTimeout(320);
  const rotated = await page.screenshot({ path: join(output, 'rotated.png') });
  assert(!zoomed.equals(rotated), 'Dragging the hull should change the frame');
  await press('Escape');
  assert(await preview.isHidden());
  assert.equal(await page.locator('#craft strong').textContent(), 'Vesper');
  await checkFleet('flight');
  await page.keyboard.press('c');
  await page.locator('#aim').waitFor({ state: 'visible' });
  const empty = await capture('first-person', false);
  if (empty.bright >= 50) errors.push('Craft lights remain in the first-person view');
  await page.keyboard.press('c');
  await page.keyboard.press('l');
  await page.locator('body.landed').waitFor({ state: 'attached' });
  await page.locator('#jump').waitFor({ state: 'hidden' });
  await page.locator('[data-a=cycle]').click();
  await checkFleet('day');
  await page.keyboard.press('n');
  await page.waitForFunction(() => Number(document.querySelector('#phase').value) > 800);
  await checkFleet('night');
  await press('x');
  await page.locator('[data-view=next]').click();
  await page.locator('[data-view=use]').click();
  assert.equal(await page.locator('#craft strong').textContent(), 'Vesper');
  assert(await page.locator('body.landed').count());
  await press('x');
  await page.locator('[data-view=prev]').click();
  await page.locator('[data-view=use]').click();
  await page.keyboard.press('l');
  await page.locator('body.landed').waitFor({ state: 'detached' });
  await page.locator('#jump').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#craft strong').textContent(), 'Halo');
  assert.deepEqual(errors, []);
  console.log(
    'PASS | Hangar, rotation, pilot selection, red arrays in flight and red spill on the ground by day and night for three models. Clean first-person view.',
  );
} finally {
  await browser.close();
}
