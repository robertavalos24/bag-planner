// The 3D materials, as the bag and the samples take them up and let them go.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { MAT } from '../src/data.js';
import { leatherMaterial, disposeMaterial } from '../src/leather-material.js';

// just enough of a browser's canvas for a material's pictures to be made here: nothing is drawn on it
const pixels = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({}, {
  get: (_, k) => (k === 'getImageData' ? (x, y, w, h) => pixels(w, h) : k === 'createImageData' ? pixels : /^create.*Gradient$/.test(k) ? () => ({ addColorStop() {} }) : () => {}),
  set: () => true,
});
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
const made = {};
const mat = (k) => made[k] || (made[k] = leatherMaterial(k, '#a8692e'));

// three.js compiles a shader program for each kind of material and shares it among the materials of that kind.
// It throws the program away when the last of them is disposed of, and compiles it afresh for the next one. A bag
// in a new colour is new materials of the old kinds, so letting the old ones go by dispose() made every colour
// (and every size, for the materials made with each build) compile programs the page had compiled before:
// a quarter of a second each where 3D is drawn without a graphics card.
test('a material let go frees its textures and keeps its compiled program for the next of its kind', () => {
  const map = new THREE.Texture(), normalMap = new THREE.Texture(), roughnessMap = new THREE.Texture();
  // the glaze follows the grain: one texture, held twice
  const m = new THREE.MeshPhysicalMaterial({ map, normalMap, roughnessMap, clearcoatNormalMap: normalMap });
  const freed = [];
  for (const [name, t] of Object.entries({ map, normalMap, roughnessMap })) t.addEventListener('dispose', () => freed.push(name));
  // the renderer frees a material's program when it hears this
  m.addEventListener('dispose', () => freed.push('the program'));
  disposeMaterial(m);
  assert.deepEqual(freed.sort(), ['map', 'normalMap', 'roughnessMap']);
});

test('the bag and the samples let materials go that way only', () => {
  for (const file of ['bag3d.js', 'leather-view.js', 'main.js', 'bobbles.js']) {
    const src = readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /material\.dispose\(\)|\bm\.dispose\(\)|[mM]at\.dispose\(\)/, file + ' disposes of a material itself');
  }
});

// three.js compiles one shader program for each kind of material, and a material's kind is the set of pictures it
// carries (with a few other things). The leathers came in five kinds: with hollows or without, glazed or not, and
// python with its markings. Each kind's program takes a third of a second to compile where 3D is drawn without a
// graphics card, the first time a leather of that kind is shown: on a swatch, on a sample, or on the bag.
const carries = (m) => ['aoMap', 'clearcoatMap', 'clearcoatNormalMap'].filter((k) => m[k]).join(' ') + (m.sheen ? ' sheen' : '') + ' | ' + m.customProgramCacheKey();
test('the leathers are of one kind to the 3D context, python of a second for its markings, suede and the stitches of a third', () => {
  const kinds = new Map();
  for (const k of Object.keys(MAT)) { const c = carries(mat(k)); kinds.set(c, [...(kinds.get(c) || []), k]); }
  assert.deepEqual([...kinds.values()].map((l) => l.join(' ')).sort(), ['pebbled fine tumbled box vegtan croc ostrich lizard stingray gator', 'python', 'suede rib single bobble'].sort());
  assert.equal(mat('python').customProgramCacheKey(), 'markings');
  assert.match(carries(mat('croc')), /^aoMap clearcoatMap clearcoatNormalMap \| /);
  assert.match(carries(mat('suede')), /^aoMap sheen \| /);
});
test('a leather is lit as it was: with no hollows its hollows are plain white, with no glaze its glaze is nil', () => {
  const white = (t) => t.image.width === 1 && t.image.height === 1 && [...t.image.data].join() === '255,255,255,255';
  for (const k of ['box', 'vegtan', 'suede']) assert.ok(white(mat(k).aoMap), k + ' has no hollows: plain white leaves the light as it is');
  for (const k of ['box', 'vegtan']) assert.ok(white(mat(k).clearcoatMap), k + ': its glaze is whole all over');
  for (const k of ['pebbled', 'croc', 'gator', 'python', 'rib']) { assert.ok(mat(k).aoMap.image.width >= 512, k + ' keeps its hollows'); }
  for (const k of ['croc', 'gator', 'python', 'fine']) assert.equal(mat(k).clearcoatMap, mat(k).aoMap, k + ': the glaze still thins in the hollows');
  for (const k of Object.keys(MAT)) assert.equal(mat(k).clearcoat, MAT[k].clear, k + ': as glazed as it was');
  assert.equal(mat('pebbled').clearcoat, 0);
  assert.equal(mat('tumbled').clearcoat, 0);
  for (const k of ['suede', 'rib', 'single', 'bobble']) assert.equal(mat(k).clearcoatNormalMap, null, k + ' is soft: no glaze to follow the grain');
});
test('the plain white picture is one for all materials, and stays when a material is let go', () => {
  const white = mat('box').aoMap, freed = [];
  assert.equal(mat('suede').aoMap, white);
  assert.equal(mat('vegtan').clearcoatMap, white);
  white.addEventListener('dispose', () => freed.push('white'));
  const m = leatherMaterial('box', '#1f1d1d');
  m.map.addEventListener('dispose', () => freed.push('map'));
  m.normalMap.addEventListener('dispose', () => freed.push('normalMap'));
  disposeMaterial(m);
  assert.deepEqual(freed.sort(), ['map', 'normalMap']);
});
