// The 3D materials, as the bag and the samples take them up and let them go.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { MAT, tileOf } from '../src/data.js';
import { markingsSpan } from '../src/grain.js';
import { leatherMaterial, disposeMaterial, LUSTRE } from '../src/leather-material.js';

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
test('the leathers are of one kind to the 3D context, python of a second for its markings, suede of a third for its nap, the stitches of a fourth', () => {
  const kinds = new Map();
  for (const k of Object.keys(MAT)) { const c = carries(mat(k)); kinds.set(c, [...(kinds.get(c) || []), k]); }
  assert.deepEqual([...kinds.values()].map((l) => l.join(' ')).sort(), ['pebbled fine tumbled box vegtan croc ostrich lizard stingray gator', 'python', 'suede', 'rib single bobble'].sort());
  assert.equal(mat('python').customProgramCacheKey(), 'markings');
  assert.equal(mat('suede').customProgramCacheKey(), 'markings');
  assert.match(carries(mat('croc')), /^aoMap clearcoatMap clearcoatNormalMap \| /);
  assert.match(carries(mat('suede')), /^aoMap sheen \| markings$/);
  assert.match(carries(mat('rib')), /^aoMap sheen \| (?!markings)/);
});
// What the material's shader is given for its markings: the picture, and how much more slowly than the grain it is
// looked up (a surface's uv counts repeats of the grain).
const laidOver = (m) => {
  const shader = { uniforms: {}, fragmentShader: '#include <map_pars_fragment>\n#include <map_fragment>' };
  m.onBeforeCompile(shader);
  return shader;
};
test("python's markings and suede's nap are each one picture for all dyes, laid over the dye at their own size", () => {
  for (const k of ['python', 'suede']) {
    const a = laidOver(mat(k)), b = laidOver(leatherMaterial(k, '#22314f'));
    assert.ok(a.uniforms.markMap.value.isTexture, k);
    assert.equal(a.uniforms.markMap.value, b.uniforms.markMap.value, k + ': the same picture under every dye');
    assert.equal(a.uniforms.markMap.value.wrapS, THREE.RepeatWrapping);
    assert.equal(a.uniforms.markMap.value.wrapT, THREE.RepeatWrapping);
    assert.equal(a.uniforms.markScale.value, tileOf(k) / markingsSpan(k), k + ': one picture to its whole span');
    assert.match(a.fragmentShader, /diffuseColor\.rgb \*= sRGBToLinear\( texture2D\( markMap, vUv \* markScale \) \)\.rgb;/);
  }
  assert.notEqual(laidOver(mat('python')).uniforms.markMap.value, laidOver(mat('suede')).uniforms.markMap.value, 'each its own picture');
  assert.equal(laidOver(mat('python')).fragmentShader, laidOver(mat('suede')).fragmentShader, 'laid over in the same way');
  assert.equal(mat('rib').onBeforeCompile.toString(), new THREE.MeshPhysicalMaterial().onBeforeCompile.toString(), 'yarn has no markings');
});
test('a leather is lit as it was: with no hollows its hollows are plain white, with no glaze its glaze is nil', () => {
  const white = (t) => t.image.width === 1 && t.image.height === 1 && [...t.image.data].join() === '255,255,255,255';
  for (const k of ['box', 'vegtan', 'suede']) assert.ok(white(mat(k).aoMap), k + ' has no hollows: plain white leaves the light as it is');
  for (const k of ['box', 'vegtan']) assert.ok(white(mat(k).clearcoatMap), k + ': its glaze is whole all over');
  for (const k of ['pebbled', 'croc', 'gator', 'python', 'rib']) { assert.ok(mat(k).aoMap.image.width >= 512, k + ' keeps its hollows'); }
  for (const k of ['croc', 'gator', 'python', 'fine']) assert.equal(mat(k).clearcoatMap, mat(k).aoMap, k + ': the glaze still thins in the hollows');
  for (const k of ['suede', 'rib', 'single', 'bobble']) assert.equal(mat(k).clearcoatNormalMap, null, k + ' is soft: no glaze to follow the grain');
});
// A matte leather is not a dead surface. Finished calfskin has a soft lustre, a broad sheen that moves over a panel
// as the bag turns; drawn with none, pebbled calf read as felt, or card. So a leather with little or no glaze takes
// a thin coat all the same, a rough one, which spreads the lamp's light where a glaze would mirror the lamp. A glazed
// leather keeps its own glaze, and suede and yarn, whose nap catches the light in its own way, take none.
const GLAZED = ['fine', 'box', 'croc', 'python', 'lizard', 'stingray', 'gator'], MATTE = ['pebbled', 'tumbled', 'ostrich', 'vegtan'], SOFT = ['suede', 'rib', 'single', 'bobble'];
test('every material is glazed, matte or soft', () => {
  assert.deepEqual([...GLAZED, ...MATTE, ...SOFT].sort(), Object.keys(MAT).sort());
  for (const k of GLAZED) assert.ok(MAT[k].clear >= LUSTRE.coat, k);
  for (const k of MATTE) assert.ok(MAT[k].clear < LUSTRE.coat, k);
});
test('a leather with little or no glaze takes a soft lustre: a thin coat, rough enough to spread the light', () => {
  for (const k of MATTE) {
    assert.equal(mat(k).clearcoat, LUSTRE.coat, k + ': as thin a coat as any');
    assert.ok(mat(k).clearcoatRoughness >= 0.35 && mat(k).clearcoatRoughness <= 0.5, `${k}: ${mat(k).clearcoatRoughness}`);
  }
  // thin: at 0.3 the light from behind laid a chalky bloom on a lid seen from the front
  assert.ok(LUSTRE.coat >= 0.2 && LUSTRE.coat <= 0.26, 'a lustre, not a glaze: ' + LUSTRE.coat);
  // the less finish a leather has, the broader its sheen
  const rough = (k) => mat(k).clearcoatRoughness;
  assert.ok(rough('pebbled') === rough('tumbled') && rough('pebbled') > rough('ostrich') && rough('ostrich') > rough('vegtan'), MATTE.map(rough).join(' '));
});
test('a glazed leather keeps its glaze as it was, sharp enough to mirror the room', () => {
  for (const k of GLAZED) {
    assert.equal(mat(k).clearcoat, MAT[k].clear, k);
    assert.equal(mat(k).clearcoatRoughness, 0.16, k);
  }
});
test('suede and yarn take no coat', () => {
  for (const k of SOFT) assert.equal(mat(k).clearcoat, 0, k);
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
