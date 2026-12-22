// The room the bag is lit in. Its floor is 7 below the bag: looking at a glossy panel from e degrees above the
// horizon, the panel mirrors the floor 7 / tan(e) from the middle of the room.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { floorShade, FLOOR_DEPTH, frameTop, STAND_TOP, SHADOW_Y, sharedLighting, studioEnvironment } from '../src/studio.js';

const mirrored = (deg) => floorShade(FLOOR_DEPTH / Math.tan((deg * Math.PI) / 180));

test('the floor is a dark card under the bag and a white sweep beyond it', () => {
  assert.ok(floorShade(0) <= 0.1, 'dark right under the bag');
  assert.ok(floorShade(19) >= 0.75, 'white at the walls');
  for (let r = 0; r < 20; r += 0.25) assert.ok(floorShade(r + 0.25) >= floorShade(r), `never darker further out (${r})`);
});

test('a glossy leather mirrors the card from above and the sweep from the front', () => {
  // the Top view looks down from 76°, and the open bag is seen from 54° to about 65°
  for (const e of [76, 65, 54]) assert.ok(mirrored(e) < 0.2, `${e}° above: ${mirrored(e).toFixed(2)}`);
  // the three-quarter view stands 17° above the horizon, the front and side views 7°
  for (const e of [17, 7]) assert.ok(mirrored(e) > 0.7, `${e}° above: ${mirrored(e).toFixed(2)}`);
});

test('the camera frames an opened bag no higher over it than when it was shut', () => {
  // shut: a crossbody 17 tall under a strap that rises to 72. The picture takes in six tenths of the bag's height
  // of strap; the rest goes out of the top, so the bag fills the view
  const shut = frameTop(72, 17, 0);
  assert.ok(Math.abs(shut - 27.2) < 1e-9, 'got ' + shut);
  // open, its flap standing to 30: the picture ends at the flap, not six tenths of the taller opened bag over it,
  // which left the bag small under a great loop of strap
  assert.equal(frameTop(72, 30, 0, shut), 30);
  // a short flap that stands lower than the shut bag's picture leaves the picture as it was
  assert.ok(Math.abs(frameTop(72, 22, 0, shut) - 27.2) < 1e-9);
  // a bucket opens without anything rising: its picture stays as it was
  const bucket = frameTop(80, 28, 0);
  assert.equal(frameTop(80, 28, 0, bucket), bucket);
  // a bag with no strap is framed to its own top: handles up when shut, fallen when open, a lid standing
  assert.equal(frameTop(54, 54, 0), 54);
  assert.equal(frameTop(32, 32, 0, 54), 32);
  assert.equal(frameTop(47, 47, 0, 30), 47);
  // and a bag that does not stand on the floor is measured from its own base
  assert.ok(Math.abs(frameTop(90, 20, 10) - 26) < 1e-9);
});

test('the soft shadow under the bag lies on the stand, below the bag’s base', () => {
  // The bag's base is at 0 and its floor is seen from inside when the bag is open: a shadow above 0 would lie over
  // that floor and darken it, as it once did. So the shadow lies under the base and over the stand's top.
  assert.ok(SHADOW_Y < 0, 'under the bag’s base');
  assert.ok(STAND_TOP < SHADOW_Y, 'over the stand’s top');
  // each gap is wider than the depth the picture can tell apart from as far off as the view zooms out (500 cm,
  // with the camera's near plane at 1 cm and 24 bits of depth), three times over, so nothing flickers
  const finest = (500 * 500) / (1 * 2 ** 24);
  assert.ok(-SHADOW_Y >= 3 * finest, 'room between the shadow and the base');
  assert.ok(SHADOW_Y - STAND_TOP >= 3 * finest, 'room between the stand and the shadow');
  // and the stand stays a hair under the bag, never a visible step
  assert.ok(STAND_TOP >= -0.15);
});

test('the script and the bag use those heights, not numbers of their own', () => {
  const read = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
  assert.match(read('bag3d.js'), /shadow\.position\.y = SHADOW_Y;/);
  assert.match(read('main.js'), /R3\.plinth\.position\.y=STAND_TOP-0\.8;/);
});

// The studio's light is a picture the 3D context makes from the room: three quarters of a million points, each
// blurred from twenty others, several times over. With a graphics card that is nothing; without one it takes over
// a second. The samples have a 3D context of their own beside the bag's, and made the same picture a second time.
const lightingTarget = () => {
  const texture = new THREE.Texture();
  Object.assign(texture, { format: THREE.RGBEFormat, type: THREE.UnsignedByteType, encoding: THREE.RGBEEncoding, mapping: THREE.CubeUVReflectionMapping, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });
  return { width: 4, height: 2, texture };
};
// a 3D context that hands back `fill` for every number of a picture read from it
const context = (fill, lost = false) => {
  const log = [], gl = { RGBA: 6408, UNSIGNED_BYTE: 5121, isContextLost: () => lost, readPixels: (x, y, w, h, f, t, px) => { log.push(['read', x, y, w, h, f, t]); px.fill(fill); } };
  let bound = 'the page';
  return { log, getContext: () => gl, getRenderTarget: () => bound, setRenderTarget: (t) => { bound = t; log.push(['bind', t]); } };
};
test("a second 3D context is handed the first one's lighting, read back as it is, not made again", () => {
  const made = [], make = (r) => { const t = lightingTarget(); made.push([r, t]); return t; };
  const lighting = sharedLighting(make), bag = context(7), samples = context(0);
  const first = lighting(bag);
  assert.equal(made.length, 1);
  assert.equal(first, made[0][1].texture, 'the first context has the lighting it made');
  const copy = lighting(samples);
  assert.equal(made.length, 1, 'made once');
  assert.notEqual(copy, first, "a picture of its own: one context cannot use another's");
  assert.deepEqual([copy.image.width, copy.image.height, copy.image.data.length], [4, 2, 32]);
  assert.ok(copy.image.data.every((v) => v === 7), 'the same numbers');
  for (const k of ['format', 'type', 'encoding', 'mapping', 'magFilter', 'minFilter', 'wrapS', 'wrapT']) assert.equal(copy[k], first[k], k + ' as the first has it');
  assert.equal(copy.flipY, false, 'the rows as they were read');
  assert.equal(copy.generateMipmaps, false);
  assert.ok(copy.version > 0, 'marked to be sent to its context');
  // the first context is left as it was found: bound to the page again
  assert.deepEqual(bag.log, [['bind', made[0][1]], ['read', 0, 0, 4, 2, 6408, 5121], ['bind', 'the page']]);
  assert.deepEqual(samples.log, [], 'nothing was asked of the second context');
});
test('where the first context is gone, or its lighting reads back empty, the lighting is made anew', () => {
  for (const [name, bag] of [['lost', context(7, true)], ['empty', context(0)]]) {
    const made = [], lighting = sharedLighting((r) => { const t = lightingTarget(); made.push(r); return t; }), samples = context(9);
    lighting(bag);
    const second = lighting(samples);
    assert.deepEqual(made, [bag, samples], name);
    assert.equal(second.image, undefined, name + ': its own lighting, not a copy');
    if (name === 'lost') assert.deepEqual(bag.log, [], 'a lost context is asked nothing');
  }
});
test('a context that asks again has its lighting made again: only another context gets a copy', () => {
  const made = [], lighting = sharedLighting((r) => { made.push(r); return lightingTarget(); }), bag = context(7);
  lighting(bag);
  lighting(bag);
  assert.equal(made.length, 2);
  assert.deepEqual(bag.log, []);
});
test('the bag and the samples take their lighting from the one shared studio', () => {
  assert.equal(typeof studioEnvironment, 'function');
  const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
  assert.match(src('studio.js'), /export const studioEnvironment = sharedLighting\(/);
  assert.match(src('main.js'), /scene\.environment=studioEnvironment\(renderer\)/);
  assert.match(src('leather-view.js'), /scene\.environment = studioEnvironment\(renderer\)/);
});
