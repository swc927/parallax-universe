import { build } from 'esbuild';
import { readFileSync as read, writeFileSync as write, mkdirSync, readdirSync } from 'node:fs';
const code = (
  await build({
    entryPoints: ['src/app.js'],
    bundle: true,
    minify: true,
    write: false,
    target: 'es2022',
  })
).outputFiles[0].text;
const packed = {};
let css = [
  'ui',
  'overview',
  'beam',
  'globe',
  'arsenal',
  'planetfall',
  'habitat',
  'reef',
  'ocean',
  'aquarium',
]
  .map((name) => read('src/' + name + '.css', 'utf8'))
  .join('\n');
// Package only game asset IDs. Synced duplicate files and filesystem metadata
// can appear next to the originals and must not change the portable release.
for (let file of readdirSync('assets')) {
  if (!/^[a-zA-Z0-9_-]+\.(webp|woff2)$/.test(file)) continue;
  const font = file.endsWith('.woff2'),
    name = file.split('.')[0];
  const url =
    'data:' +
    (font ? 'font/woff2' : 'image/webp') +
    ';base64,' +
    read('assets/' + file).toString('base64');
  if (font) css = css.replace(file, url);
  else packed[name] = url;
}
const licenses = readdirSync('licenses')
  .filter((name) => /^[a-zA-Z0-9_-]+\.txt$/.test(name))
  .map((f) => read('licenses/' + f, 'utf8'))
  .join('\n');
const html = read('src/ui.html', 'utf8')
  .replace('/*STYLE*/', () => css)
  .replace(
    '/*APP*/',
    () =>
      '\n</script><script type="application/json" id="assets">' +
      JSON.stringify(packed, null, 1) +
      '</script>\n<script>window.packed=JSON.parse(document.getElementById("assets").textContent);document.getElementById("assets").remove();for(const id of Object.keys(window.packed)){const str=window.packed[id];const data=Uint8Array.fromBase64?Uint8Array.fromBase64(str.split(",")[1]):Uint8Array.from(atob(str.split(",")[1]),c=>c.charCodeAt(0));window.packed[id]=URL.createObjectURL(new Blob([data],{type:"image/webp"}))}\nconst app=document.createElement("script");app.src=URL.createObjectURL(new Blob([' +
      JSON.stringify(code.replaceAll('</script>', '<\\/script>')) +
      '],{type:"text/javascript"}));document.body.append(app);',
  )
  .replace(
    '<!--NOTICES-->',
    () => '<!--\n' + licenses + '\n' + read('CREDITS.md', 'utf8') + '\n-->',
  );
mkdirSync('dist', { recursive: true });
write('dist/index.html', html);
console.log('Standalone build', (html.length / 1e6).toFixed(1), 'MB');
