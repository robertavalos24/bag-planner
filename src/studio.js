// The room the bag and the samples are shown in, for their soft light and their reflections: a photographer's
// lightbox. Pale walls, a white floor with a dark card in its middle, a big soft light overhead and another down
// the left (the key), a narrow strip on the right, a rim light behind and a gentle fill from the front. Seen from
// its middle, as an environment map: x to the right, y up, z towards the viewer of the bag's front.
import * as THREE from 'three';

// The floor lies this far below the middle of the room. How bright it is r from its own middle: a white sweep,
// with a dark card laid under the bag, as a photographer lays one under anything glossy. A glazed leather seen
// from above mirrors the floor close under it, and from the front the floor far away: so looking down on the
// bag, or into it, the leather mirrors the card and keeps its colour, and from the front it still mirrors the sweep.
export const FLOOR_DEPTH = 7;
export function floorShade(r) {
  const u = Math.min(1, Math.max(0, (r - 2.5) / 11.5));
  return 0.08 + 0.7 * u * u * (3 - 2 * u);
}

// Heights, in cm, of what the bag stands on. The bag's base is at 0. The stand's top is a hair under it, so the two
// never flicker where an open bag shows its floor, and the soft shadow under the bag lies between them: on the
// stand, and under the bag's floor, so the floor is not darkened by it when you look down into the bag.
export const STAND_TOP = -0.1, SHADOW_Y = -0.05;

// How high the picture of the bag reaches, for the camera to fit. `allTop` is the top of everything, a shoulder
// strap included; `bagTop` and `bagBase` are the bag without one. Shut, the picture takes in six tenths of the
// bag's height of strap and lets the rest go out of the top, so the bag fills the view. Open, pass what that came
// to as `shutTop`: the picture reaches no higher than that, or than the opened bag itself where a flap stands taller.
export function frameTop(allTop, bagTop, bagBase, shutTop = null) {
  return Math.min(allTop, shutTop === null ? bagTop + 0.6 * (bagTop - bagBase) : Math.max(bagTop, shutTop));
}

// The room as a 3D context lights with it: three.js makes a picture of it (a render target, which the caller keeps),
// three quarters of a million points, each blurred from twenty others, several times over.
function lightingOf(renderer) {
  const scene = new THREE.Scene(), box = new THREE.BoxGeometry(1, 1, 1), mats = [];
  const lit = (v, side = THREE.FrontSide) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v * 0.985, v * 0.96), side }); mats.push(m); return m; };
  const panel = (v, w, h, d, x, y, z) => { const m = new THREE.Mesh(box, lit(v)); m.scale.set(w, h, d); m.position.set(x, y, z); scene.add(m); };
  const room = new THREE.Mesh(box, lit(0.4, THREE.BackSide));
  room.scale.set(40, 40, 40);
  scene.add(room);
  const floor = new THREE.PlaneGeometry(40, 40, 64, 64), fp = floor.attributes.position, shades = new Float32Array(fp.count * 3);
  for (let i = 0; i < fp.count; i++) { const v = floorShade(Math.hypot(fp.getX(i), fp.getY(i))); shades.set([v, v * 0.985, v * 0.96], i * 3); }
  floor.setAttribute('color', new THREE.BufferAttribute(shades, 3));
  floor.rotateX(-Math.PI / 2);
  floor.translate(0, -FLOOR_DEPTH, 0);
  const sweep = new THREE.MeshBasicMaterial({ vertexColors: true });
  mats.push(sweep);
  scene.add(new THREE.Mesh(floor, sweep));
  panel(3.6, 20, 0.2, 14, -2, 19.6, 3); // overhead
  panel(6, 0.2, 18, 13, -19.6, 6, 6); // the key, left and a little forward
  panel(2.4, 0.2, 14, 5, 19.6, 5, -2); // a strip on the right
  panel(3, 14, 8, 0.2, 2, 9, -19.6); // the rim, behind
  panel(1.5, 16, 9, 0.2, -3, 10, 19.6); // the fill, in front
  const pm = new THREE.PMREMGenerator(renderer), target = pm.fromScene(scene, 0.03);
  pm.dispose();
  box.dispose();
  floor.dispose();
  for (const m of mats) m.dispose();
  return target;
}

// The lighting picture `target`, which 3D context `renderer` made, as a texture another context can use: the same
// numbers, read back as they are. Null where they cannot be read: the context is lost, or the picture comes back
// empty (every point of the room has light, so its fourth number, which scales its brightness, is above nought).
function copyOfLighting(renderer, target) {
  const gl = renderer.getContext();
  if (gl.isContextLost()) return null;
  const { width, height, texture: t } = target, px = new Uint8Array(width * height * 4), was = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, px);
  renderer.setRenderTarget(was);
  let any = false;
  for (let i = 3; i < px.length && !any; i += 4) any = px[i] > 0;
  return any ? new THREE.DataTexture(px, width, height, t.format, t.type, t.mapping, t.wrapS, t.wrapT, t.magFilter, t.minFilter, t.anisotropy, t.encoding) : null;
}

// Lighting for each 3D context that asks. With a graphics card, making it is nothing; without one it takes over a
// second, and holds the page for as long. The page has two contexts, the bag's and the samples' (a context cannot
// use another's pictures), and both are lit by the same room: so the lighting is made for the first to ask, and
// any other is handed a copy of that picture. `make` makes it: (renderer) => the render target that holds it.
export function sharedLighting(make) {
  let first = null;
  return (renderer) => {
    const copy = first && first.renderer !== renderer ? copyOfLighting(first.renderer, first.target) : null;
    if (copy) return copy;
    const target = make(renderer);
    if (!first) first = { renderer, target };
    return target.texture;
  };
}
// The room as an environment map for scene.environment, in 3D context `renderer`
export const studioEnvironment = sharedLighting(lightingOf);
