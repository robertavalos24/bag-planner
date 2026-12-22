// The installable app: the manifest, its icons and screenshots, the pages' links to them, and the offline worker.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { LT, CR, MIXES, STYLES } from '../src/data.js';

const pub = (f) => new URL('../public/' + f, import.meta.url);
const manifest = JSON.parse(readFileSync(pub('manifest.webmanifest'), 'utf8'));
const html = readFileSync(new URL('../planner.html', import.meta.url), 'utf8');
const home = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

// pixel size of a PNG or JPEG file
function imageSize(file) {
  const b = readFileSync(file);
  if (b.readUInt32BE(0) === 0x89504e47) return { type: 'image/png', w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i < b.length; ) {
      const marker = b[i + 1], len = b.readUInt16BE(i + 2);
      // start-of-frame markers hold the size; C4, C8 and CC are other tables
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { type: 'image/jpeg', w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
      i += 2 + len;
    }
  }
  return { type: 'unknown' };
}

test('manifest opens the app in its own window from whatever folder it is served from', () => {
  assert.equal(manifest.start_url, './planner.html'); // the installed app opens straight into the planner
  assert.equal(manifest.scope, './');
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.name && manifest.description);
  assert.ok(manifest.short_name.length <= 12, 'short name fits under a home screen icon');
});

test('every icon and screenshot exists, with the size and type the manifest gives', () => {
  for (const img of [...manifest.icons, ...manifest.screenshots]) {
    assert.ok(existsSync(pub(img.src)), img.src + ' is missing');
    if (img.type === 'image/svg+xml') {
      assert.match(readFileSync(pub(img.src), 'utf8'), /^<svg[^>]+viewBox="0 0 512 512"/);
      continue;
    }
    const { type, w, h } = imageSize(pub(img.src));
    assert.equal(type, img.type, img.src);
    assert.equal(`${w}x${h}`, img.sizes, img.src);
  }
});

test('icons cover Chrome, Edge and Android home screens', () => {
  const has = (size, purpose) => manifest.icons.some((i) => i.sizes === size && i.type === 'image/png' && i.purpose === purpose);
  for (const size of ['192x192', '512x512']) {
    assert.ok(has(size, 'any'), size + ' icon');
    assert.ok(has(size, 'maskable'), size + ' maskable icon for Android');
  }
});

test('screenshots for the install dialog on a computer and on a phone', () => {
  for (const form of ['wide', 'narrow']) {
    const s = manifest.screenshots.find((x) => x.form_factor === form);
    assert.ok(s && s.label, form + ' screenshot with a label');
    const [w, h] = s.sizes.split('x').map(Number);
    assert.ok(Math.min(w, h) >= 320 && Math.max(w, h) <= 3840 && Math.max(w, h) / Math.min(w, h) <= 2.3, s.src + ' fits the size rules');
    assert.ok(form === 'wide' ? w > h : h > w, s.src + ' orientation');
  }
});

test('the page links the manifest and an iPhone home screen icon', () => {
  for (const page of [html, home]) assert.match(page, /<link rel="manifest" href="\/manifest\.webmanifest">/);
  const apple = html.match(/<link rel="apple-touch-icon" href="\/([^"]+)">/);
  assert.ok(apple, 'apple-touch-icon link');
  const { type, w, h } = imageSize(pub(apple[1]));
  assert.deepEqual([type, w, h], ['image/png', 180, 180]);
  assert.match(html, /<meta name="apple-mobile-web-app-title" content="[^"]{1,12}">/);
  assert.match(html, /<button id="install" class="ghost" hidden>/);
});

test('every element the scripts look up by id is on the page', () => {
  for (const f of ['main.js', 'leather-view.js']) {
    const js = readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
    const ids = new Set([...js.matchAll(/\$\('([\w-]+)'\)/g)].map((m) => m[1]));
    assert.ok(ids.size > 5, f);
    for (const id of ids) assert.match(html, new RegExp(`id="${id}"`), `${f}: #${id}`);
  }
});

test('the material picker opens every leather and stitch up close, in a dialog with a name and a close button', () => {
  assert.equal(Object.keys(LT).length, 12);
  assert.equal(Object.keys(CR).length, 3);
  assert.match(html, /<button id="leathersOpen" class="lopen">See every leather and stitch up close<\/button>/);
  const label = html.match(/<dialog id="leathers" aria-labelledby="(\w+)">/);
  assert.ok(label, 'dialog');
  assert.match(html, new RegExp(`<h2 id="${label[1]}">[^<]+</h2>`));
  assert.match(html, /<button id="leathersClose" class="lclose" aria-label="Close">/);
});

test('the front page opens the planner, each style, each idea and the open bag, and every picture it shows exists', () => {
  assert.ok((home.match(/href="planner\.html"/g) || []).length >= 2, 'Open the planner links');
  assert.equal(Object.keys(STYLES).length, 7);
  for (const s of Object.keys(STYLES)) assert.match(home, new RegExp(`href="planner\\.html#style=${s}"`), s);
  assert.equal(MIXES.length, 21);
  for (let i = 0; i < MIXES.length; i++) assert.match(home, new RegExp(`href="planner\\.html#mix=${i}"`), 'idea ' + i);
  assert.match(home, /href="planner\.html#tab=inside"/);
  const pics = [...home.matchAll(/<img[^>]* src="\.\/([^"]+)"/g)].map((m) => m[1]);
  for (let i = 0; i < MIXES.length; i++) assert.ok(pics.includes(`src/home/mix${i}.jpg`), 'a picture of idea ' + i);
  for (const s of Object.keys(STYLES)) assert.ok(pics.includes(`src/home/${s}.jpg`), 'a picture of the ' + s);
  for (const k of [...Object.keys(LT), ...Object.keys(CR)]) assert.ok(pics.includes(`src/home/leather-${k}.jpg`), 'a picture of ' + k);
  for (const f of new Set(pics)) assert.ok(existsSync(new URL('../' + f, import.meta.url)), f + ' exists');
  // each picture is the size the page says it is, so nothing jumps as it loads
  for (const tag of home.match(/<img[^>]*>/g)) {
    const [, f] = tag.match(/ src="\.\/([^"]+)"/) || [];
    if (!f || !/\.(jpg|png)$/.test(f)) continue;
    const { w, h } = imageSize(new URL('../' + f, import.meta.url));
    assert.equal(`${tag.match(/ width="(\d+)"/)?.[1]}x${tag.match(/ height="(\d+)"/)?.[1]}`, `${w}x${h}`, f);
  }
  for (const tag of home.match(/<img[^>]*>/g)) assert.match(tag, /alt="[^"]*"/, 'every picture has alt text: ' + tag.slice(0, 60));
  assert.match(home, /<button class="btn line install-btn" type="button" hidden>/);
  assert.match(home, /<script type="module" src="\/src\/home\.js"><\/script>/);
});

test('the offline worker keeps both pages', () => {
  const sw = readFileSync(pub('sw.js'), 'utf8');
  assert.match(sw, /c\.addAll\(\['\.\/', '\.\/planner\.html'/);
});

test('the offline worker has the lines the build fills in', () => {
  const sw = readFileSync(pub('sw.js'), 'utf8');
  assert.equal(sw.split("const CACHE = 'stitch-draft-dev';").length, 2);
  assert.equal(sw.split('const FILES = [];').length, 2);
});
