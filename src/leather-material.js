// One surface, leather or crochet, the same on the 3D bag and on the samples: the material's colour with its grain,
// the tilt of the grain for the light (normal map), where it shines (roughness map) and its clear coat, which
// follows the grain as a glaze does, and how deep its hollows lie (ambient occlusion, which three.js reads from
// a second uv set: withUv2 gives a geometry one). Textures are laid out in centimetres: a surface's uv is in cm and the
// texture repeats every tileOf(type) cm. Centred grains (an alligator belly) have their middle at uv (0, 0).
// Some carry a picture over their dye, wider than the grain's repeat (a python's markings, suede's nap, a hide's
// own clouds of tone), and those also darken towards a burnished edge, by the `wear` each point of a piece is given.
import * as THREE from 'three';
import { MAT, tileOf } from './data.js';
import { grainCanvas, normalOf, roughOf, aoOf, crestTone, markingsOf, markingsSpan } from './grain.js';
import { bobbleShadowTexture } from './bobbles.js';

function tex(canvas, type, srgb) {
  const t = new THREE.CanvasTexture(canvas), r = 1 / tileOf(type);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.repeat.set(r, r);
  if (MAT[type].centred) t.offset.set(0.5, 0.5);
  if (srgb) t.encoding = THREE.sRGBEncoding;
  return t;
}

// three.js compiles a shader program for each kind of material, and a material's kind is the set of pictures it
// carries. Each program takes a third of a second to compile where 3D is drawn without a graphics card, the first
// time a material of its kind is drawn: on the bag, on a swatch or on a sample. So the materials here are of as few
// kinds as their looks allow. Every leather carries the same set: its hollows, and a glaze that follows the grain
// and thins in the hollows. One that has no hollows takes this plain white picture for them, which leaves the
// light as it is; one that has no glaze has a thin, rough coat for its lustre. The leathers with a picture laid over
// their dye are a kind of their own (python for its markings, vegetable-tanned and tumbled leather for the tone of
// their hide), the yarns (which catch the light in another way) are a third, and suede, as soft as yarn and with
// the streaks of its nap for markings, is a fourth.
const WHITE = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);

// How closely the glaze follows the grain: it lies over big scales and dips between them, but smooths over
// tiny ones, which then shine together as one surface instead of glittering one by one.
const FOLLOW = { lizard: 0.15, stingray: 0.35 };

// A matte leather is not a dead surface: finished calfskin has a soft lustre, a broad sheen that moves over a panel
// as the bag turns. Drawn with none, pebbled calf read as felt. So a leather with less glaze than `coat` takes a coat
// that thin all the same, a rough one, which spreads the lamp's light where a glaze would mirror the lamp: `rough`
// on a leather with no finish at all, and finer by `finer` of whatever glaze the leather has. A glazed leather keeps
// its own glaze, sharp enough to mirror the room, and the soft ones take none.
export const LUSTRE = { coat: 0.24, rough: 0.45, finer: 0.5 };
const GLAZE = 0.16; // how rough a true glaze is
const coatOf = (L, soft) => (soft ? [0, GLAZE] : L.clear >= LUSTRE.coat ? [L.clear, GLAZE] : [LUSTRE.coat, LUSTRE.rough - LUSTRE.finer * L.clear]);

// A maker rubs the cut edge of vegetable-tanned leather until it is dark and smooth (no other leather here
// burnishes: their edges are painted), and the leather beside the edge darkens with it. BURNISH: what such a
// leather's dye is multiplied by at the edge itself, in linear light: about the tone of its painted edge, and
// browner. How near an edge each point of a piece is, is its `wear`, from 0 to 1 (burnish.js).
export const BURNISH = { vegtan: [0.5, 0.44, 0.38] };
export const burnishes = (type) => type in BURNISH;
const UNWORN = [1, 1, 1];

// A python's markings, the streaks of suede's nap, or the clouds of a hide's tone, laid over the dye: one picture
// for every material of the kind, as it is the same for all dyes. It covers more of a surface than one repeat of
// the grain (markingsSpan cm each way), so the material's shader looks it up that much more slowly than its other
// maps, and multiplies it into the colour (the picture is in screen colours, as the dye's is). The same shader
// darkens the dye towards a burnished edge: by the square of each point's wear, so most at the edge and soon none.
const laid = {};
function withMarkings(m, type) {
  const picture = markingsOf(type);
  if (!picture) return;
  let marks = laid[type];
  if (!marks) {
    marks = laid[type] = new THREE.CanvasTexture(picture);
    marks.wrapS = marks.wrapT = THREE.RepeatWrapping;
    marks.anisotropy = 8;
  }
  const scale = tileOf(type) / markingsSpan(type), burnish = new THREE.Vector3(...(BURNISH[type] || UNWORN));
  m.onBeforeCompile = (shader) => {
    shader.uniforms.markMap = { value: marks };
    shader.uniforms.markScale = { value: scale };
    shader.uniforms.burnish = { value: burnish };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float wear;\nvarying float vWear;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvWear = wear;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D markMap;\nuniform float markScale;\nuniform vec3 burnish;\nvarying float vWear;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n\tdiffuseColor.rgb *= sRGBToLinear( texture2D( markMap, vUv * markScale ) ).rgb;\n\tdiffuseColor.rgb *= mix( vec3( 1.0 ), burnish, vWear * vWear );');
  };
  m.customProgramCacheKey = () => 'markings';
  m.userData.wears = true;
}

// A new material (with its own textures, which disposeMaterial frees) for leather or crochet type in colour col.
export function leatherMaterial(type, col, side = THREE.FrontSide) {
  const L = MAT[type], soft = type === 'suede' || !!L.crochet, normal = tex(normalOf(type), type), ao = aoOf(type), hollows = ao ? tex(ao, type) : WHITE;
  const [clearcoat, clearcoatRoughness] = coatOf(L, soft);
  const m = new THREE.MeshPhysicalMaterial({
    map: tex(grainCanvas(type, col), type, true),
    normalMap: normal,
    roughnessMap: tex(roughOf(type), type),
    aoMap: hollows,
    roughness: 1,
    metalness: 0,
    clearcoat,
    clearcoatRoughness,
    envMapIntensity: soft ? 0.85 : 1,
    side,
  });
  if (!soft) {
    const f = FOLLOW[type] ?? 0.6;
    m.clearcoatNormalMap = normal;
    m.clearcoatNormalScale = new THREE.Vector2(f, f);
    // the glaze shines on the tops of the grain, not down in the gaps between scales
    m.clearcoatMap = hollows;
  }
  // suede's nap, and the soft jersey of T-shirt yarn, catch the light at a low angle, a little paler than the colour
  if (soft) m.sheen = new THREE.Color(col).lerp(new THREE.Color('#ffffff'), L.crochet ? 0.18 : 0.3).convertSRGBToLinear();
  withMarkings(m, type);
  return m;
}

// The yarn of the bobble stitch's bobbles, which are shapes of their own (bobbles.js): the same soft, matte yarn as
// the fabric they stand on, in the tone that fabric has on the tops of its stitches. A bobble's own colours
// darken it down in its grooves.
export function bobbleMaterial(col) {
  const m = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(crestTone('bobble', col)).convertSRGBToLinear(), vertexColors: true, roughness: 0.94, metalness: 0, envMapIntensity: 0.85 });
  m.sheen = new THREE.Color(col).lerp(new THREE.Color('#ffffff'), 0.18).convertSRGBToLinear();
  return m;
}
// the soft shadow each bobble lays on the fabric round its foot
export function bobbleShadowMaterial() {
  return new THREE.MeshBasicMaterial({ color: 0x000000, map: bobbleShadowTexture(), transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false });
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
// A material with markings reads a wear for each point of what it is drawn on: give every such mesh in root that
// has none a wear of nothing all over
export function withWear(root) {
  root.traverse((o) => {
    const g = o.isMesh && o.material && o.material.userData.wears && o.geometry;
    if (g && g.attributes.position && !g.attributes.wear) g.setAttribute('wear', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
  });
}
// Let a material go: free every texture it holds. Its compiled shader program stays with the renderer, which
// shares one among the materials of a kind and would throw it away with the last of them (material.dispose() tells
// it to). The next bag is made of new materials of the same kinds, so that program would be compiled again at every
// change of colour or size: a quarter of a second each where 3D is drawn without a graphics card. Kept, the
// programs number a few dozen at most, one for each kind of material, whatever the colours.
export function disposeMaterial(m) {
  for (const t of new Set(TEX_KEYS.map((k) => m[k]))) if (t && t !== WHITE) t.dispose();
}
