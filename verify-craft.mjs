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
const fleet = [...names, 'Aurora', 'Peregrine', 'Nomad'];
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

  // Frame regions use this test's fixed 1024 × 640 viewport. Keep the HUD,
  // selection cards, tooltips and the reflected ship on the hangar floor out.
  async function capture(stage, name) {
    const label = name ? stage + '-' + name : stage;
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
    );
    const image = await page.screenshot({ path: join(output, label + '.png') });
    const result = await page.evaluate(
      async ({ png, stage, name }) => {
        const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
        const flight = stage === 'flight' || stage === 'first-person';
        const landed = stage === 'day' || stage === 'night';
        const [x, y, w, h] = landed
          ? [363, 284, 298, 149]
          : flight
            ? [288, 368, 364, 112]
            : [108, 349, 812, 167];
        const canvas = new OffscreenCanvas(w, h);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bitmap, -x, -y);
        bitmap.close();
        const buf = ctx.getImageData(0, 0, w, h).data;
        let bright = 0,
          count = 0;
        const columns = new Uint16Array(w),
          rgb = [0, 0, 0];
        for (let i = 0; i < buf.length; i += 4) {
          const r = buf[i],
            g = buf[i + 1],
            b = buf[i + 2];
          const col = (i / 4) % w,
            px = col + x,
            py = Math.floor(i / 4 / w) + y;
          // The blue limb of Earth otherwise reads as an ice-blue emitter.
          if (flight && px > 515 && (px < 560 || py < 430)) continue;
          if (landed && py >= 404) {
            // Two lakeshore patches just below the hulls. The terrain and
            // time of day stay fixed while we change the active craft.
            if (py >= 411 && px >= 405 && px < 620 && (px < 480 || px >= 545)) {
              rgb[0] += r;
              rgb[1] += g;
              rgb[2] += b;
              count++;
            }
            continue;
          }
          // Test hue and chroma separately from brightness. White reflections
          // are common, as are warm red highlights in the previous release.
          const cyan = b > 178 && b - r > 56 && g - r > 0.68 * (b - r);
          const gold = r > 180 && r - b > 38 && g - b > 0.47 * (r - b) && r > g;
          const violet = b > 178 && b - g > 46 && r - g > 11;
          const match = name
            ? { Vesper: cyan, Kestrel: gold, Halo: violet }[name]
            : cyan || gold || violet;
          if (!match) continue;
          columns[col]++;
          bright++;
        }
        // Isolated hot pixels cannot extend the apparent width of an array.
        const first = columns.findIndex((n) => n >= 2);
        const last = columns.findLastIndex((n) => n >= 2);
        const ground = count ? rgb.map((v) => Math.round((v / count) * 10) / 10) : undefined;
        return { bright, spread: last - first, ground };
      },
      { png: image.toString('base64'), stage, name },
    );
    console.log(label, result);
    return result;
  }

  async function checkFleet(stage) {
    const patches = [];
    for (const [i, name] of names.entries()) {
      await page.keyboard.press(String(i + 1));
      assert.equal(await page.locator('#craft strong').textContent(), name);
      const { bright, ground, spread } = await capture(stage, name);
      if (bright < 150 || spread < 115) errors.push(stage + ' lacks distributed ' + name + ' lights');
      if (ground) patches.push(ground);
    }
    if (stage === 'flight') return;
    // Ground colour depends on the terrain and ambient light. Compare the
    // same patches across models to isolate each vehicle's contribution.
    const tints = patches.map(([r, g, b]) => [g - r, Math.min(r - g, g - b), b - g]);
    for (const [i, name] of names.entries()) {
      const other = tints.filter((_, j) => j !== i).map((p) => p[i]);
      if (Math.max(...patches[i]) < 24 || tints[i][i] < Math.max(...other) + 3)
        errors.push(stage + ' lacks distinctive ground lighting for ' + name);
    }
  }

  // Preview all six hulls without changing the pilot's active selection.
  const preview = page.locator('#inspection');
  const press = (k) => page.keyboard.press(k);
  await press('h');
  await page.locator('[data-a=inspect]').click();
  await preview.waitFor({ state: 'visible' });
  for (const [i, name] of names.entries()) {
    await press(String(i + 1));
    assert.equal(await preview.locator('h2').textContent(), name);
    const result = await capture('hangar', name);
    if (result.bright < 500 || result.spread < 275)
      errors.push('Missing visible LEDs in ' + name + ' inspection');
  }
  // Walk the rest of the fleet from Halo and verify wraparound in both directions.
  for (const name of [...fleet.slice(3), fleet[0]]) {
    await page.locator('[data-view=next]').click();
    assert.equal(await preview.locator('h2').textContent(), name);
  }
  await page.locator('[data-view=prev]').click();
  assert.equal(await preview.locator('h2').textContent(), 'Nomad');
  await press('3');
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
  // Isolate the exterior lights from the illuminated instrument panel.
  await page.keyboard.press('v');
  const empty = await capture('first-person');
  await page.keyboard.press('v');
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
  assert.equal(await page.locator('#craft strong').textContent(), 'Aurora');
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
    'PASS | Hangar, rotation, pilot selection, cyan, gold and violet lights in flight and distinct ground illumination by day and night. Clean first-person view.',
  );
} finally {
  await browser.close();
}
