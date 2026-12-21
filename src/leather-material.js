// One leather surface, the same on the 3D bag and on the leather samples: the leather's colour with its grain,
// the tilt of the grain for the light (normal map), where it shines (roughness map) and its clear coat, which
// follows the grain as a glaze does, and how deep its hollows lie (ambient occlusion, which three.js reads from
// a second uv set: withUv2 gives a geometry one). Textures are laid out in centimetres: a surface's uv is in cm and the
// texture repeats every tileOf(type) cm. Centred grains (an alligator belly) have their middle at uv (0, 0).
import * as THREE from 'three';
import { LT, tileOf } from './data.js';
import { grainCanvas, normalOf, roughOf, aoOf } from './grain.js';

function tex(canvas, type, srgb) {
  const t = new THREE.CanvasTexture(canvas), r = 1 / tileOf(type);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.repeat.set(r, r);
  if (LT[type].centred) t.offset.set(0.5, 0.5);
  if (srgb) t.encoding = THREE.sRGBEncoding;
  return t;
}

// How closely the glaze follows the grain: it lies over big scales and dips between them, but smooths over
// tiny ones, which then shine together as one surface instead of glittering one by one.
const FOLLOW = { lizard: 0.15, stingray: 0.35 };

// A new material (with its own textures, which dispose() frees) for leather type in colour col.
export function leatherMaterial(type, col, side = THREE.FrontSide) {
  const L = LT[type], normal = tex(normalOf(type), type);
  const m = new THREE.MeshPhysicalMaterial({
    map: tex(grainCanvas(type, col), type, true),
    normalMap: normal,
    roughnessMap: tex(roughOf(type), type),
    roughness: 1,
    metalness: 0,
    clearcoat: L.clear,
    clearcoatRoughness: 0.16,
    envMapIntensity: type === 'suede' ? 0.35 : 1,
    side,
  });
  const ao = aoOf(type), hollows = ao && tex(ao, type);
  if (hollows) m.aoMap = hollows;
  if (L.clear) {
    const f = FOLLOW[type] ?? 0.6;
    m.clearcoatNormalMap = normal;
    m.clearcoatNormalScale = new THREE.Vector2(f, f);
    // the glaze shines on the tops of the grain, not down in the gaps between scales
    if (hollows) m.clearcoatMap = hollows;
  }
  // suede's nap catches the light at a low angle, a little paler than the leather
  if (type === 'suede') m.sheen = new THREE.Color(col).lerp(new THREE.Color('#ffffff'), 0.3).convertSRGBToLinear();
  return m;
}

const TEX_KEYS = ['map', 'bumpMap', 'alphaMap', 'normalMap', 'roughnessMap', 'emissiveMap', 'aoMap', 'clearcoatMap', 'clearcoatNormalMap'];
// three.js reads ambient occlusion through a second uv set: give every mesh in root whose material has an
// aoMap one, the same as its first
export function withUv2(root) {
  root.traverse((o) => {
    const g = o.isMesh && o.material && o.material.aoMap && o.geometry;
    if (g && g.attributes.uv && !g.attributes.uv2) g.setAttribute('uv2', g.attributes.uv);
  });
}
// free a material and every texture it holds
export function disposeMaterial(m) {
  for (const k of new Set(TEX_KEYS.map((k) => m[k]).filter(Boolean))) k.dispose();
  m.dispose();
}
