// The room the bag and the samples are shown in, for their soft light and their reflections: a photographer's
// studio. Dim walls, so that what is bright in it shows in whatever mirrors it: a white floor with a dark card in
// its middle, a softbox up to the left in front (the key, where the lamp that lights the bag stands), another
// overhead, a fill on the right, a dim card behind, and two long cards that fade along their length, which put a
// sheen that fades across a flat panel. Seen from its middle, as an environment map: x to the right, y up, z
// towards the viewer of the bag's front.
import * as THREE from 'three';

// A direction in the room, as a unit vector: `az` degrees round from the front (+z) towards the right (+x), `el`
// degrees up from level.
export function dirOf(az, el) {
  const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180;
  return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
}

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
// The ground the stand is on, which shows nothing but the bag's shadow: a disc this far across, the stand's height
// under its top.
export const GROUND_R = 160, GROUND_Y = STAND_TOP - 1.6;

// The lamp that lights the bag (the key): up to the left in front, `az` round and `el` up from the bag's middle,
// which it lights `light` strong. It stands close, as a photographer sets a softbox, so its light falls off across
// the bag: the corner nearest it is lit `fall` times as much as the farthest, and a flat panel is not one flat tone.
// Its light is a cone `cone` degrees to each side of where it points, wide enough to take in the whole bag.
// It is strong enough to give the bag's front about as much light as the whole room does: the room lights from all
// round and throws no shadow, and while it did two thirds of the work a bag had hardly a shaded side.
export const KEY = { az: -38, el: 50, light: 2.25, fall: 2, cone: 50 };
// That lamp for a bag whose middle is at `cen` and which reaches `r` from it: where it stands (three of those and a
// little more away, so every bag is lit alike), and its numbers as three.js takes them. Its light is nothing at
// `distance` and falls off as (1 - d / distance) ^ decay on the way. The shadow's picture ends at `distance` too,
// and where that end crossed the ground the soft shadow drew a hairline across the floor: so the reach is past the
// ground's far edge, and it is `decay` that makes the light fall off across the bag. `near` is where the shadow's
// picture starts, in front of the bag.
export function keyLight(cen, r) {
  const d = 3 * r + 10, u = dirOf(KEY.az, KEY.el), half = Math.min(r, GROUND_R / 2); // a bag is never that big: the sum below stays sound
  const decay = Math.log(KEY.fall) / Math.log((GROUND_R + half) / (GROUND_R - half)), distance = d + GROUND_R;
  return { position: cen.map((v, i) => v + d * u[i]), distance, decay, intensity: KEY.light / Math.pow(1 - d / distance, decay), near: 10 };
}

// How the picture is exposed: for the lamp and the room together, so the lit front of a bag comes out as bright as
// its leather is. And the two lesser lights whose strength goes with that: a faint light from all round (white from
// above, warm from below), and the light on the camera, which comes up as the bag opens to show its inside.
export const EXPOSURE = 0.54, AMBIENT = 0.11, HEAD = 0.68;

// The ground shows nothing but the bag's shadow, so how deep the shadow is at a spot stands for how much of the lamp's
// light the bag kept from it: FLOOR_SHADE deep where the lamp lights the ground as it does under the bag's middle,
// and less where its light is less. A lamp this close hardly lights the ground far behind the bag; left as deep
// there as beside the bag, the shadow of a tall strap ran across the floor in two long streaks.
export const FLOOR_SHADE = 0.2;
// The lamp `k` (keyLight) aimed at `aim`, as the sum below takes it: where it stands, which way it points, the
// cosine of its cone's edge, its reach and how it falls off, and what the sum comes to on the ground under `aim`.
export function groundShadow(k, aim) {
  const to = aim.map((v, i) => v - k.position[i]), len = Math.hypot(...to);
  const g = { at: k.position, aim: to.map((v) => v / len), cone: Math.cos((KEY.cone * Math.PI) / 180), reach: k.distance, fall: k.decay };
  return { ...g, ref: keyOnGround(g, [aim[0], GROUND_Y, aim[2]]) };
}
// How strongly that lamp lights level ground at `at`: three.js's own sum for a spot light (its cone fading from the
// middle to nothing at the edge, its fall-off with distance), times how squarely the light meets the ground.
function keyOnGround(g, at) {
  const to = g.at.map((v, i) => v - at[i]), far = Math.hypot(...to), dir = to.map((v) => v / far);
  const t = Math.min(1, Math.max(0, (-(dir[0] * g.aim[0] + dir[1] * g.aim[1] + dir[2] * g.aim[2]) - g.cone) / (1 - g.cone)));
  return t * t * (3 - 2 * t) * Math.pow(Math.min(1, Math.max(0, 1 - far / g.reach)), g.fall) * Math.max(dir[1], 0);
}
// The share of FLOOR_SHADE the shadow has at `at` on the ground: 1 under the bag's middle and nearer the lamp.
export const groundShade = (g, at) => Math.min(1, keyOnGround(g, at) / g.ref);
// The same sum in the ground's shader. The values it reads: made once, and set for each bag (setGroundShadow).
export function groundUniforms() {
  return { keyAt: { value: new THREE.Vector3() }, keyAim: { value: new THREE.Vector3(0, -1, 0) }, keyCone: { value: 0 }, keyReach: { value: 1 }, keyFall: { value: 1 }, keyRef: { value: 1 } };
}
export function setGroundShadow(u, k, aim) {
  const g = groundShadow(k, aim);
  u.keyAt.value.set(...g.at);
  u.keyAim.value.set(...g.aim);
  u.keyCone.value = g.cone;
  u.keyReach.value = g.reach;
  u.keyFall.value = g.fall;
  u.keyRef.value = g.ref;
}
// three.js's shader for a surface that shows only shadow, edited as it is compiled (a material's onBeforeCompile):
// the shadow's depth is multiplied by groundShade. Each edit must find its place: a three.js whose shader reads
// otherwise would leave the shadow as deep all over, without a word.
export function fadeGroundShadow(shader, u) {
  const swap = (text, from, to) => {
    if (text.split(from).length !== 2) throw new Error('the shadow shader of this three.js does not read as expected: ' + from);
    return text.replace(from, to);
  };
  shader.vertexShader = swap(swap(shader.vertexShader, 'void main() {', 'varying vec3 vGroundAt;\nvoid main() {'),
    '#include <begin_vertex>', '#include <begin_vertex>\n\tvGroundAt = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
  shader.fragmentShader = swap(swap(shader.fragmentShader, 'uniform float opacity;',
    'uniform float opacity;\nuniform vec3 keyAt;\nuniform vec3 keyAim;\nuniform float keyCone;\nuniform float keyReach;\nuniform float keyFall;\nuniform float keyRef;\nvarying vec3 vGroundAt;'),
  'gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );',
  'vec3 toKey = keyAt - vGroundAt;\n\tfloat keyFar = length( toKey );\n\tvec3 keyDir = toKey / keyFar;\n'
    + '\tfloat keyLit = smoothstep( keyCone, 1.0, dot( - keyDir, keyAim ) ) * pow( clamp( 1.0 - keyFar / keyReach, 0.0, 1.0 ), keyFall ) * max( keyDir.y, 0.0 ) / keyRef;\n'
    + '\tgl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) * min( keyLit, 1.0 ) );');
  Object.assign(shader.uniforms, u);
}

// A second light, far off behind the bag and above, a touch to the lamp's side, which casts no shadow: it picks out
// the far edges, and when the bag is turned round it lifts the back, which the lamp does not reach, to about a third
// of what the lamp gives the front, so the back can still be read. A level face, such as the top of a lid, mirrors
// it forwards, and glazed scales throw it back in pin points; so it stands where that mirror image falls midway
// between the front view and the top view, some 35° from each and from the three-quarter view.
export const RIM = { az: -175, el: 42, light: 0.52 };
// How high the picture of the bag reaches, for the camera to fit. `allTop` is the top of everything, a shoulder
// strap included; `bagTop` and `bagBase` are the bag without one. Shut, the picture takes in six tenths of the
// bag's height of strap and lets the rest go out of the top, so the bag fills the view. Open, pass what that came
// to as `shutTop`: the picture reaches no higher than that, or than the opened bag itself where a flap stands taller.
export function frameTop(allTop, bagTop, bagBase, shutTop = null) {
  return Math.min(allTop, shutTop === null ? bagTop + 0.6 * (bagTop - bagBase) : Math.max(bagTop, shutTop));
}

// How bright the room's walls are, and the cards that stand in it: each `w` wide and `h` high, `v` bright, facing
// the middle of the room from `dist` away, `az` round and `el` up. Where each is, is where it shows:
//  key   the softbox, where the lamp stands: the highlight on anything rounded, a handle, a piped edge, a scale
//  top   a softbox overhead: lights whatever faces up
//  fill  on the right in front, held high: lifts the shaded side. Not low: the samples are draped towards the
//        viewer and mirror the room low in front, and a card there washed a glazed sample pale down one side
//  back  dim, behind on the left: what a flat top mirrors in the three-quarter view, so a glazed lid keeps its colour
export const WALL = 0.14;
export const CARDS = [
  { name: 'key', v: 7, w: 16, h: 13, az: -40, el: 44, dist: 19 },
  { name: 'top', v: 2.2, w: 20, h: 14, az: 0, el: 82, dist: 19.8 },
  { name: 'fill', v: 1.5, w: 20, h: 13, az: 60, el: 30, dist: 19 },
  { name: 'back', v: 0.8, w: 22, h: 10, az: -160, el: 22, dist: 19 },
];
// Two long cards bent round the room, `dist` from its middle, from `from` to `to` round and `low` to `high` up,
// whose brightness changes along them: `knots` are [degrees round, brightness] pairs, in order.
//  front  low in front on the left. A flat front seen from the three-quarter view mirrors it, bright at the
//         panel's left edge and all but dark by its right: the sheen across a glazed front, where one tone was
//  side   behind on the right, dimmer: the same for the side of the bag, which stays the shaded side
export const SWEEPS = [
  { name: 'front', knots: [[-85, 0.5], [-58, 2.2], [-22, 0.14]], from: -85, to: -5, low: -24, high: 16, dist: 18.6 },
  { name: 'side', knots: [[105, 0.5], [118, 1.6], [156, 0.14]], from: 105, to: 165, low: -24, high: 30, dist: 18.6 },
];
// How bright sweep `s` is `az` degrees round: eased from each knot to the next, and as its end knots beyond them
export function sweepShade(s, az) {
  const k = s.knots;
  if (az <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) {
    if (az <= k[i][0]) { const t = (az - k[i - 1][0]) / (k[i][0] - k[i - 1][0]); return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * t * t * (3 - 2 * t); }
  }
  return k[k.length - 1][1];
}

// The room as a 3D context lights with it: three.js makes a picture of it (a render target, which the caller keeps),
// three quarters of a million points, each blurred from twenty others, several times over.
function lightingOf(renderer) {
  const scene = new THREE.Scene(), box = new THREE.BoxGeometry(1, 1, 1), mats = [], geoms = [];
  const tint = (v) => [v, v * 0.985, v * 0.96]; // the room's light is a little warm
  const lit = (v, side = THREE.FrontSide) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(...tint(v)), side }); mats.push(m); return m; };
  const room = new THREE.Mesh(box, lit(WALL, THREE.BackSide));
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
  for (const c of CARDS) {
    const m = new THREE.Mesh(box, lit(c.v));
    m.scale.set(c.w, c.h, 0.2);
    m.position.set(...dirOf(c.az, c.el).map((v) => v * c.dist));
    m.lookAt(0, 0, 0);
    scene.add(m);
  }
  // each sweep: a strip of wall bent round the room's middle, a step every two degrees, shaded along its length
  const both = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mats.push(both);
  for (const s of SWEEPS) {
    const n = Math.ceil((s.to - s.from) / 2), pos = [], col = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const az = s.from + ((s.to - s.from) * i) / n, [x, , z] = dirOf(az, 0), c = tint(sweepShade(s, az));
      for (const el of [s.low, s.high]) { pos.push(x * s.dist, Math.tan((el * Math.PI) / 180) * s.dist, z * s.dist); col.push(...c); }
      if (i < n) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    geoms.push(g);
    scene.add(new THREE.Mesh(g, both));
  }
  const pm = new THREE.PMREMGenerator(renderer), target = pm.fromScene(scene, 0.03);
  pm.dispose();
  box.dispose();
  floor.dispose();
  for (const g of geoms) g.dispose();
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
// A context asks again when the graphics card was taken from the page and given back: the picture it made went
// with it (there is nothing left of that one to let go), and the one it makes now is the one copied from then on.
export function sharedLighting(make) {
  let first = null;
  return (renderer) => {
    const copy = first && first.renderer !== renderer ? copyOfLighting(first.renderer, first.target) : null;
    if (copy) return copy;
    const target = make(renderer);
    if (!first || first.renderer === renderer) first = { renderer, target };
    return target.texture;
  };
}
// The room as an environment map for scene.environment, in 3D context `renderer`
export const studioEnvironment = sharedLighting(lightingOf);
