// The 3D materials, as the bag and the samples take them up and let them go.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { disposeMaterial } from '../src/leather-material.js';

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
