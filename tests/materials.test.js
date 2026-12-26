// The 3D materials, as the bag and the samples take them up and let them go.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { MAT, tileOf } from '../src/data.js';
import { markingsSpan } from '../src/grain.js';
import { leatherMaterial, disposeMaterial, LUSTRE, BURNISH, burnishes, withWear } from '../src/leather-material.js';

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
// A leather that shows its hide (vegetable-tanned, tumbled) carries a picture over its dye as python does, and is
// of python's kind: four kinds still.
const carries = (m) => ['aoMap', 'clearcoatMap', 'clearcoatNormalMap'].filter((k) => m[k]).join(' ') + (m.sheen ? ' sheen' : '') + ' | ' + m.customProgramCacheKey();
test('the leathers are of one kind to the 3D context, those with a picture over their dye of a second (a hide, a python), suede of a third for its nap, the stitches of a fourth', () => {
  const kinds = new Map();
  for (const k of Object.keys(MAT)) { const c = carries(mat(k)); kinds.set(c, [...(kinds.get(c) || []), k]); }
  assert.deepEqual([...kinds.values()].map((l) => l.join(' ')).sort(), ['pebbled fine box croc ostrich lizard stingray gator', 'tumbled vegtan python', 'suede', 'rib single bobble'].sort());
  for (const k of ['python', 'suede', 'vegtan', 'tumbled']) assert.equal(mat(k).customProgramCacheKey(), 'markings', k);
  // (a kind is also whether a material has a coat at all: these three all have one)
  for (const k of ['python', 'vegtan', 'tumbled']) assert.ok(mat(k).clearcoat > 0 && !mat(k).sheen, k);
  assert.match(carries(mat('croc')), /^aoMap clearcoatMap clearcoatNormalMap \| /);
  assert.match(carries(mat('suede')), /^aoMap sheen \| markings$/);
  assert.match(carries(mat('rib')), /^aoMap sheen \| (?!markings)/);
});
// What the material's shader is given for its markings: the picture, and how much more slowly than the grain it is
// looked up (a surface's uv counts repeats of the grain).
const laidOver = (m) => {
  const shader = { uniforms: {}, vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n}', fragmentShader: '#include <map_pars_fragment>\n#include <map_fragment>' };
  m.onBeforeCompile(shader);
  return shader;
};
test("python's markings, suede's nap and a hide's tone are each one picture for all dyes, laid over the dye at their own size", () => {
  for (const k of ['python', 'suede', 'vegtan', 'tumbled']) {
    const a = laidOver(mat(k)), b = laidOver(leatherMaterial(k, '#22314f'));
    assert.ok(a.uniforms.markMap.value.isTexture, k);
    assert.equal(a.uniforms.markMap.value, b.uniforms.markMap.value, k + ': the same picture under every dye');
    assert.equal(a.uniforms.markMap.value.wrapS, THREE.RepeatWrapping);
    assert.equal(a.uniforms.markMap.value.wrapT, THREE.RepeatWrapping);
    assert.equal(a.uniforms.markScale.value, tileOf(k) / markingsSpan(k), k + ': one picture to its whole span');
    assert.match(a.fragmentShader, /diffuseColor\.rgb \*= sRGBToLinear\( texture2D\( markMap, vUv \* markScale \) \)\.rgb;/);
  }
  const pictures = ['python', 'suede', 'vegtan', 'tumbled'].map((k) => laidOver(mat(k)).uniforms.markMap.value);
  assert.equal(new Set(pictures).size, 4, 'each its own picture (tumbled calf shows its hide less than vegetable-tanned leather)');
  for (const k of ['suede', 'vegtan', 'tumbled']) {
    assert.equal(laidOver(mat('python')).fragmentShader, laidOver(mat(k)).fragmentShader, k + ': laid over in the same way');
    assert.equal(laidOver(mat('python')).vertexShader, laidOver(mat(k)).vertexShader, k);
  }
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

// ---------- burnished edges ----------
// A maker rubs the cut edge of vegetable-tanned leather until it is dark and smooth, and the leather beside the
// edge darkens with it. Each point of a piece has a `wear`, from 0 (as dyed) to 1 (the edge itself): the builder
// gives it (burnish.js), and the material darkens the dye by it. No other leather burnishes: their edges are painted.
test('only a leather whose edges burnish is darkened by wear, and the planner says the same of its edges', () => {
  for (const k of Object.keys(MAT)) assert.equal(burnishes(k), MAT[k].edges === 'Edges burnish', k);
  assert.deepEqual(Object.keys(BURNISH), ['vegtan']);
  const tint = (k) => laidOver(mat(k)).uniforms.burnish.value.toArray();
  assert.deepEqual(tint('vegtan'), BURNISH.vegtan);
  for (const k of ['python', 'tumbled', 'suede']) assert.deepEqual(tint(k), [1, 1, 1], k + ' keeps its dye wherever it is worn');
});
test('a burnished edge is as dark as edge paint a shade or two under the leather, and warmer', () => {
  const [r, g, b] = BURNISH.vegtan;
  assert.ok(r > g && g > b, 'burnishing browns the leather: it takes most from the blue');
  // what the dye is multiplied by is in linear light: on the screen that is this much of its tone
  const onScreen = ((r + g + b) / 3) ** (1 / 2.2);
  assert.ok(onScreen > 0.62 && onScreen < 0.76, `about the 0.7 of the painted edge of vegetable-tanned leather: ${onScreen.toFixed(3)}`);
});
test("the material reads each point's wear and darkens the dye by its square: most at the edge, and soon none", () => {
  for (const k of ['vegtan', 'python', 'suede', 'tumbled']) {
    const sh = laidOver(mat(k));
    assert.match(sh.vertexShader, /#include <common>\nattribute float wear;\nvarying float vWear;/, k);
    assert.match(sh.vertexShader, /#include <begin_vertex>\n\tvWear = wear;/, k);
    assert.match(sh.fragmentShader, /uniform vec3 burnish;\nvarying float vWear;/, k);
    assert.match(sh.fragmentShader, /diffuseColor\.rgb \*= mix\( vec3\( 1\.0 \), burnish, vWear \* vWear \);/, k);
    assert.equal(mat(k).userData.wears, true, k + ' reads wear');
  }
  for (const k of ['pebbled', 'box', 'croc', 'rib']) assert.ok(!mat(k).userData.wears, k + ' reads none');
});
test('every piece drawn in a material that reads wear has a wear for each point: none, unless it was given some', () => {
  const root = new THREE.Group();
  const piece = (m, wear) => { const g = new THREE.PlaneGeometry(2, 2, 3, 3); if (wear) g.setAttribute('wear', new THREE.BufferAttribute(Float32Array.from({ length: 16 }, () => wear), 1)); const me = new THREE.Mesh(g, m); root.add(me); return g; };
  const bare = piece(mat('vegtan')), given = piece(mat('vegtan'), 0.5), nap = piece(mat('suede')), plain = piece(mat('pebbled')), other = piece(new THREE.MeshBasicMaterial());
  withWear(root);
  for (const [g, name] of [[bare, 'vegetable-tanned'], [nap, 'suede']]) {
    assert.equal(g.attributes.wear.count, 16, name);
    assert.equal(g.attributes.wear.itemSize, 1, name);
    assert.ok(g.attributes.wear.array.every((w) => w === 0), name + ': none');
  }
  assert.ok(given.attributes.wear.array.every((w) => w === 0.5), 'what it was given stays');
  assert.equal(plain.attributes.wear, undefined, 'a material that reads none needs none');
  assert.equal(other.attributes.wear, undefined);
});
