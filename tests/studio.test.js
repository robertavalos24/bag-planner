// The room the bag is lit in. Its floor is 7 below the bag: looking at a glossy panel from e degrees above the
// horizon, the panel mirrors the floor 7 / tan(e) from the middle of the room.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { floorShade, FLOOR_DEPTH, frameTop, STAND_TOP, SHADOW_Y, sharedLighting, studioEnvironment, KEY, GROUND_R, GROUND_Y, keyLight, WALL, CARDS, SWEEPS, sweepShade, dirOf, RIM, FLOOR_SHADE, groundShadow, groundShade, groundUniforms, setGroundShadow, fadeGroundShadow, EXPOSURE, AMBIENT, HEAD } from '../src/studio.js';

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
// A context asks again when the graphics card was taken from the page and given back: the picture it made went with
// it. What it makes then is the lighting handed on from there, not the picture that is gone.
test('asked again by the context that made the lighting, the new picture is the one copied for another context', () => {
  const made = [], lighting = sharedLighting((r) => { const t = lightingTarget(); made.push(t); return t; }), bag = context(7), samples = context(0);
  const first = lighting(bag), again = lighting(bag);
  assert.equal(made.length, 2);
  assert.equal(again, made[1].texture);
  assert.notEqual(again, first);
  const copy = lighting(samples);
  assert.equal(made.length, 2, 'the second context still gets a copy');
  assert.ok(copy.image.data.every((v) => v === 7));
  assert.deepEqual(bag.log[0], ['bind', made[1]], 'read from the picture made last, not the one that went');
});
// When the page is given the graphics card back, three.js sets its own state up again and sends every picture that
// was made from numbers the page still holds. The lighting is not one of those: the context drew it. So each of the
// page's two contexts asks for its lighting again then; and the bag's shadow, another drawn picture, is cast again.
test('given the graphics card back, the bag and the samples ask for their lighting again', () => {
  const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
  assert.ok(src('main.js').includes("renderer.domElement.addEventListener('webglcontextrestored',()=>{scene.environment=studioEnvironment(renderer);recast()});"), 'the bag');
  assert.ok(src('leather-view.js').includes("renderer.domElement.addEventListener('webglcontextrestored', () => { scene.environment = studioEnvironment(renderer); });"), 'the samples');
});
test('the bag and the samples take their lighting from the one shared studio', () => {
  assert.equal(typeof studioEnvironment, 'function');
  const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
  assert.match(src('studio.js'), /export const studioEnvironment = sharedLighting\(/);
  assert.match(src('main.js'), /scene\.environment=studioEnvironment\(renderer\)/);
  assert.match(src('leather-view.js'), /scene\.environment = studioEnvironment\(renderer\)/);
});

// ---------- the key light ----------
// One lamp lights the bag, up to the left in front of it, as near as a photographer sets a softbox: near enough that
// its light falls off across the bag, so a flat panel is not one flat tone. Its place and its strength are worked
// out from the bag's size, so a small pouch and a big tote are lit alike.
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// the light a lamp throws on a point, as three.js works it out: its strength, fading to nothing at its reach
const lit = (k, p) => k.intensity * Math.pow(Math.max(0, 1 - dist(k.position, p) / k.distance), k.decay);
const SIZES = [5, 9, 13, 17, 25, 40];
const middle = (r) => [0.4, 0.85 * r, -0.3];

test('the key light stands up to the left in front of the bag, three of its half-sizes off and a little more', () => {
  for (const r of SIZES) {
    const cen = middle(r), k = keyLight(cen, r), d = dist(k.position, cen);
    assert.ok(k.position[0] < cen[0] && k.position[1] > cen[1] && k.position[2] > cen[2], `left, above and in front (${r})`);
    assert.ok(Math.abs(d - (3 * r + 10)) < 1e-9, `${d} from a bag of half-size ${r}`);
    const up = (Math.asin((k.position[1] - cen[1]) / d) * 180) / Math.PI;
    assert.ok(up > 40 && up < 60, `high enough that the shadow is short, low enough to light the front: ${up}°`);
  }
});

test("the bag's middle is lit the same whatever its size", () => {
  for (const r of SIZES) {
    const cen = middle(r), k = keyLight(cen, r);
    assert.ok(Math.abs(lit(k, cen) - KEY.light) < 1e-9, `${lit(k, cen)} on a bag of half-size ${r}`);
  }
});

test('its light falls off across the bag: the corner nearest it is lit about twice as much as the farthest', () => {
  for (const r of SIZES) {
    const cen = middle(r), k = keyLight(cen, r), d = dist(k.position, cen), u = k.position.map((v, i) => (v - cen[i]) / d);
    const near = cen.map((v, i) => v + r * u[i]), far = cen.map((v, i) => v - r * u[i]), ratio = lit(k, near) / lit(k, far);
    assert.ok(ratio > 1.6 && ratio < 2.4, `${ratio.toFixed(2)} across a bag of half-size ${r}`);
  }
});

// The shadow is drawn as far as the lamp's reach (three.js ends the shadow's picture there). Where that end crossed
// the ground, the soft shadow drew a hairline across the floor behind the bag. So the reach lies beyond the ground
// all the way round, and the fall-off across the bag is kept by a steeper decay instead of a short reach.
test("the lamp's reach, where its shadow's picture ends, lies beyond the ground all the way round", () => {
  assert.ok(GROUND_R >= 150, 'the ground takes the shadow of a strap held high: ' + GROUND_R);
  assert.ok(GROUND_Y < STAND_TOP, 'the ground lies under the stand');
  for (const r of SIZES) {
    const cen = middle(r), k = keyLight(cen, r), d = dist(k.position, cen), axis = k.position.map((v, i) => (cen[i] - v) / d);
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * 2 * Math.PI, g = [GROUND_R * Math.sin(a), GROUND_Y, GROUND_R * Math.cos(a)];
      const along = g.reduce((s, v, j) => s + (v - k.position[j]) * axis[j], 0);
      assert.ok(along < k.distance - 5, `the ground's edge at ${Math.round((a * 180) / Math.PI)}° is ${along.toFixed(0)} along the lamp's line, its reach ${k.distance.toFixed(0)} (${r})`);
    }
  }
});

test("the shadow's picture starts in front of the bag, not inside it", () => {
  for (const r of SIZES) {
    const cen = middle(r), k = keyLight(cen, r);
    let nearest = Infinity;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) nearest = Math.min(nearest, dist(k.position, [cen[0] + sx * r, cen[1] + sy * r, cen[2] + sz * r]));
    assert.ok(k.near > 0 && k.near < nearest, `starts ${k.near} from the lamp, the bag's nearest corner ${nearest.toFixed(1)} (${r})`);
  }
});

// ---------- the room's cards ----------
// What a flat panel shows of the room: the direction the line of sight bounces off it. The three-quarter view looks
// from (0.55, 0.3, 0.8); azimuth is measured from the front (+z) towards the right (+x), elevation up from level.
const bounce = (eye, at, n) => {
  const v = eye.map((e, i) => e - at[i]), l = Math.hypot(...v), c = v.map((x) => x / l), k = 2 * (c[0] * n[0] + c[1] * n[1] + c[2] * n[2]), m = n.map((x, i) => k * x - c[i]);
  return { az: (Math.atan2(m[0], m[2]) * 180) / Math.PI, el: (Math.atan2(m[1], Math.hypot(m[0], m[2])) * 180) / Math.PI };
};
const EYE = [0.55, 0.3, 0.8].map((v) => (v * 95) / Math.hypot(0.55, 0.3, 0.8)); // the camera, 95 from a bag some 26 wide
const sweep = (name) => SWEEPS.find((s) => s.name === name), card = (name) => CARDS.find((c) => c.name === name);
// whether a card, as wide and as high as it is from the middle of the room, takes in a direction
const takesIn = (c, { az, el }) => {
  const turn = ((az - c.az + 540) % 360) - 180;
  return Math.abs(turn) <= (Math.atan(c.w / 2 / c.dist) * 180) / Math.PI && Math.abs(el - c.el) <= (Math.atan(c.h / 2 / c.dist) * 180) / Math.PI;
};

test("a sweep's brightness runs smoothly through its knots and stays between them", () => {
  for (const s of SWEEPS) {
    const vs = s.knots.map((k) => k[1]), lo = Math.min(...vs), hi = Math.max(...vs);
    for (const [az, v] of s.knots) assert.ok(Math.abs(sweepShade(s, az) - v) < 1e-9, `${s.name} at ${az}°`);
    assert.equal(sweepShade(s, s.knots[0][0] - 30), s.knots[0][1], 'as its first knot before it');
    assert.equal(sweepShade(s, s.knots.at(-1)[0] + 30), s.knots.at(-1)[1], 'as its last knot after it');
    for (let az = s.knots[0][0]; az <= s.knots.at(-1)[0]; az += 0.5) {
      const v = sweepShade(s, az);
      assert.ok(v >= lo - 1e-9 && v <= hi + 1e-9, `${s.name} at ${az}°: ${v}`);
      assert.ok(Math.abs(sweepShade(s, az + 0.5) - v) < 0.12 * (hi - lo), `${s.name} has no step at ${az}°`);
    }
  }
});

test('a flat front seen from the three-quarter view mirrors a sweep that is bright at its left edge and dim at its right', () => {
  const s = sweep('front'), left = bounce(EYE, [-13, 0, 0], [0, 0, 1]), right = bounce(EYE, [13, 0, 0], [0, 0, 1]);
  for (const m of [left, right]) {
    assert.ok(m.az > s.from && m.az < s.to, `the sweep reaches ${m.az.toFixed(1)}° round`);
    assert.ok(m.el > s.low && m.el < s.high, `and ${m.el.toFixed(1)}° up`);
    assert.ok(m.el > (Math.atan(-FLOOR_DEPTH / s.dist) * 180) / Math.PI, 'above where the floor hides the foot of the sweep');
  }
  assert.ok(sweepShade(s, left.az) > 3 * sweepShade(s, right.az), `${sweepShade(s, left.az).toFixed(2)} at the left edge, ${sweepShade(s, right.az).toFixed(2)} at the right`);
  assert.ok(sweepShade(s, left.az) >= 1, 'bright enough to show as a sheen on a glazed leather');
  assert.ok(sweepShade(s, right.az) <= 2 * WALL, 'and all but gone by the right edge');
});

test('the side of the bag mirrors a sweep of its own, dimmer than the front one: the side stays the shaded side', () => {
  const s = sweep('side'), m = bounce(EYE, [0, 0, 0], [1, 0, 0]);
  assert.ok(m.az > s.from && m.az < s.to && m.el > s.low && m.el < s.high, `${m.az.toFixed(1)}° round, ${m.el.toFixed(1)}° up`);
  const most = (x) => Math.max(...x.knots.map((k) => k[1]));
  assert.ok(most(s) < most(sweep('front')));
});

test('a flat top mirrors the dim card behind, so a glazed lid is not washed white', () => {
  const m = bounce(EYE, [0, 0, 0], [0, 1, 0]), seen = CARDS.filter((c) => takesIn(c, m));
  assert.deepEqual(seen.map((c) => c.name), ['back'], `${m.az.toFixed(1)}° round, ${m.el.toFixed(1)}° up`);
  assert.ok(card('back').v <= 1 && card('back').v >= 3 * WALL);
});

test('the key card is the brightest thing in the room, and stands where the key light does', () => {
  const k = card('key');
  for (const c of CARDS) if (c !== k) assert.ok(k.v >= 3 * c.v, c.name);
  for (const s of SWEEPS) for (const [, v] of s.knots) assert.ok(k.v >= 3 * v, s.name);
  assert.ok(Math.abs(k.az - KEY.az) <= 10 && Math.abs(k.el - KEY.el) <= 10, 'the lamp and its reflection agree');
});

test('the walls are dim, so the cards show in what mirrors them, and no card lies low in front on the right', () => {
  assert.ok(WALL <= 0.2);
  for (const c of CARDS) assert.ok(c.v >= 3 * WALL, c.name);
  // the samples are draped towards the viewer and mirror the room low in front, from far left to far right: a card
  // there on the right washed a glazed sample pale down its right side, beside the highlight on its left
  for (let az = 20; az <= 85; az += 5) for (const el of [-20, -10, 0]) {
    assert.deepEqual(CARDS.filter((c) => takesIn(c, { az, el })).map((c) => c.name), [], `${az}° round, ${el}° up`);
    for (const s of SWEEPS) assert.ok(!(az > s.from && az < s.to), s.name);
  }
});

// Turned round, the bag shows its back, which the lamp does not reach. A second light, from behind, keeps it within
// reading: how much a face whose normal is `n` gets of a light `az` round and `el` up, as a share of its strength.
const facing = (n, az, el) => Math.max(0, dirOf(az, el).reduce((sum, v, i) => sum + v * n[i], 0));
test('a light from behind lifts the back of the bag to between three and five tenths of what the lamp gives the front', () => {
  const front = KEY.light * facing([0, 0, 1], KEY.az, KEY.el), back = RIM.light * facing([0, 0, -1], RIM.az, RIM.el);
  assert.ok(back / front > 0.3 && back / front < 0.5, `the back gets ${(back / front).toFixed(2)} of the front`);
  assert.equal(facing([0, 0, 1], RIM.az, RIM.el), 0, 'it adds nothing to the front, which keeps its shading');
  assert.ok(RIM.el > 20 && RIM.el < 45, 'from above, so it picks out the far top edges too: ' + RIM.el);
  assert.ok(dirOf(RIM.az, RIM.el)[0] < 0, "from the lamp's side: the right of the bag stays the shaded side");
});

// A level face, such as the top of a lid, mirrors that light forwards. A glazed, scaled leather throws it back in
// pin points: while the mirror image lay 16° from the three-quarter view, the view every bag opens in, the top of a
// crocodile or alligator lid glittered white there. So the mirror image keeps well away from every view the planner
// offers of a shut bag. (Looking inside, the lid is lifted, and no level face of the outside shows.)
const VIEWS = Object.fromEntries([...readFileSync(new URL('../src/main.js', import.meta.url), 'utf8').match(/const VIEWS=\{([^}]*)\}/)[1]
  .matchAll(/(\w+):\[([^\]]*)\]/g)].map(([, name, at]) => [name, at.split(',').map(Number)]));
const apart = (a, b) => (Math.acos(Math.min(1, a.reduce((sum, v, i) => sum + v * b[i], 0) / Math.hypot(...a) / Math.hypot(...b))) * 180) / Math.PI;
test("the light from behind does not mirror off a level lid into the planner's views of a shut bag", () => {
  assert.deepEqual(Object.keys(VIEWS), ['front', 'side', 'three', 'top', 'inside'], 'the views main.js offers');
  const [x, y, z] = dirOf(RIM.az, RIM.el), mirrored = [-x, y, -z]; // where a level face throws that light
  for (const name of ['front', 'side', 'three', 'top']) {
    const off = apart(VIEWS[name], mirrored);
    assert.ok(off > 30, `${name}: the mirror image is ${off.toFixed(1)}° off`);
  }
});

// ---------- the balance of the lamp and the room ----------
// The room lights the bag from all round and throws no shadow; the lamp lights it from one side. While the room did
// two thirds of the work a bag had no shaded side to speak of: its front and its gusset came out nearly alike, as
// in a drawing. So the lamp gives the front about as much as the whole room does, and the picture is exposed for it.
// What the room shows from its middle in direction d: the nearest of its floor, its sweeps, its cards and its walls.
function roomShade(d) {
  let best = Infinity, shade = WALL;
  const hit = (t, v) => { if (t > 0 && t < best) { best = t; shade = v; } };
  hit(Math.min(...d.map((v) => 20 / Math.max(Math.abs(v), 1e-12))), WALL); // the room is 40 across
  if (d[1] < 0) { const t = FLOOR_DEPTH / -d[1], x = t * d[0], z = t * d[2]; if (Math.abs(x) <= 20 && Math.abs(z) <= 20) hit(t, floorShade(Math.hypot(x, z))); }
  const flat = Math.hypot(d[0], d[2]), az = (Math.atan2(d[0], d[2]) * 180) / Math.PI, tan = (deg) => Math.tan((deg * Math.PI) / 180);
  for (const s of SWEEPS) {
    if (!(flat > 1e-9) || az < s.from || az > s.to) continue;
    const t = s.dist / flat, y = t * d[1];
    if (y >= tan(s.low) * s.dist && y <= tan(s.high) * s.dist) hit(t, sweepShade(s, az));
  }
  for (const c of CARDS) {
    const n = dirOf(c.az, c.el), along = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
    if (!(along > 1e-9)) continue;
    // where the line of sight meets the card's plane, from the card's middle: across it (its top edge is level) and up it
    const t = c.dist / along, p = d.map((v, i) => t * v - c.dist * n[i]), rl = Math.hypot(n[0], n[2]);
    const across = (p[0] * n[2] - p[2] * n[0]) / rl, up = (-p[0] * n[1] * n[0] - p[2] * n[1] * n[2]) / rl + p[1] * rl;
    if (Math.abs(across) <= c.w / 2 && Math.abs(up) <= c.h / 2) hit(t, c.v);
  }
  return shade;
}
// The room's light on a matte face whose normal is n: its brightness all round, each direction counting for as much
// as it is square to the face (what three.js reads from the room's picture for such a face).
function roomLight(n) {
  const step = Math.PI / 180;
  let sum = 0;
  for (let i = 0; i < 180; i++) {
    const el = -Math.PI / 2 + (i + 0.5) * step, ce = Math.cos(el), se = Math.sin(el);
    for (let j = 0; j < 360; j++) {
      const a = (j + 0.5) * step, d = [Math.sin(a) * ce, se, Math.cos(a) * ce], c = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
      if (c > 0) sum += roomShade(d) * c * ce * step * step;
    }
  }
  return sum / Math.PI;
}
const FRONT = [0, 0, 1], RIGHT = [1, 0, 0], lampOn = (n) => KEY.light * facing(n, KEY.az, KEY.el);
test('what the room shows is what its cards say: the key card up to the left in front, the floor underfoot, a wall behind', () => {
  assert.equal(roomShade(dirOf(-40, 44)), CARDS.find((c) => c.name === 'key').v);
  assert.equal(roomShade(dirOf(0, 82)), CARDS.find((c) => c.name === 'top').v);
  assert.equal(roomShade([0, -1, 0]), floorShade(0));
  assert.equal(roomShade(dirOf(-58, 0)), 2.2, 'the front sweep at its brightest');
  assert.equal(roomShade(dirOf(180, 50)), WALL);
  assert.equal(roomShade(dirOf(90, 60)), WALL);
});
test('the lamp gives the front of the bag about as much light as the whole room does, so the bag has a lit side', () => {
  const room = roomLight(FRONT), lamp = lampOn(FRONT);
  assert.ok(lamp / room > 0.7 && lamp / room < 1.2, `the lamp gives the front ${lamp.toFixed(2)}, the room ${room.toFixed(2)}`);
});
test('the side away from the lamp, which only the room lights, gets between a sixth and three tenths of the front', () => {
  const front = roomLight(FRONT) + lampOn(FRONT), side = roomLight(RIGHT);
  assert.equal(lampOn(RIGHT), 0, 'the lamp does not reach it');
  assert.ok(side / front > 1 / 6 && side / front < 0.3, `the side gets ${(side / front).toFixed(2)} of the front`);
});
test('the picture is exposed for that light: the lit front comes out about as bright as when the room did most of the lighting', () => {
  // then: an exposure of 0.74, and a lamp of 1.25
  const was = 0.74 * (roomLight(FRONT) + 1.25 * facing(FRONT, KEY.az, KEY.el)), now = EXPOSURE * (roomLight(FRONT) + lampOn(FRONT));
  assert.ok(now / was > 0.85 && now / was < 1.05, `${(now / was).toFixed(2)} of what it was`);
});
test('the two lesser lights show as they did: turned up as much as the exposure came down', () => {
  // a faint light from all round, and the light on the camera that comes up as the bag opens: they were 0.08 and 0.5
  assert.ok(Math.abs(AMBIENT * EXPOSURE - 0.08 * 0.74) < 0.004, `${AMBIENT}`);
  assert.ok(Math.abs(HEAD * EXPOSURE - 0.5 * 0.74) < 0.02, `${HEAD}`);
});
test('the script exposes the picture, and sets those two lights, as the studio says', () => {
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes('renderer.toneMappingExposure=EXPOSURE;'), 'the exposure');
  assert.ok(main.includes('new THREE.HemisphereLight(0xffffff,0xd9d0c4,AMBIENT)'), 'the light from all round');
  assert.ok(main.includes('head.intensity=HEAD*R3.open;'), 'the light on the camera');
  assert.doesNotMatch(main, /head\.intensity=(?!HEAD\*R3\.open)/, 'wherever the script sets it');
});

// The ground shows nothing but the bag's shadow, so the shadow there stands for the lamp's light that the bag kept
// from it: as deep as FLOOR_SHADE where the lamp lights the ground as it does under the bag's middle, and less where
// its light is less. A lamp this close hardly lights the ground far behind the bag: left as deep there as beside the
// bag, the shadow of a tall strap ran across the floor in two long streaks.
const behind = (cen, d) => {
  const u = dirOf(KEY.az, KEY.el), h = Math.hypot(u[0], u[2]);
  return [cen[0] - (u[0] / h) * d, GROUND_Y, cen[2] - (u[2] / h) * d];
};
const BAGS = [[[0, 6, 0], 8], [[0, 8, 0], 12], [[0, 11, 0], 15], [[0, 15, 0], 17], [[0, 20, 0], 25]]; // middle, half-size
test("the shadow on the ground is whole under the bag's middle and fades behind the bag, away from the lamp", () => {
  for (const [cen, r] of BAGS) {
    const g = groundShadow(keyLight(cen, r), cen), at = (d) => groundShade(g, behind(cen, d));
    assert.equal(at(0), 1, 'whole under the middle');
    for (let d = 0; d < GROUND_R; d += 2) assert.ok(at(d + 2) <= at(d) + 1e-12, `never deeper further behind (half-size ${r}, ${d} behind)`);
    assert.ok(at(r) > 0.6 && at(r) < 0.8, `at the bag's back most of it is left (half-size ${r}: ${at(r).toFixed(2)})`);
    assert.ok(at(3 * r) > 0.2 && at(3 * r) < 0.35, `the far end of a handle's shadow still reads (half-size ${r}: ${at(3 * r).toFixed(2)})`);
    assert.ok(at(6 * r) < 0.08, `a tall strap's shadow, which runs far, is gone (half-size ${r}: ${at(6 * r).toFixed(3)})`);
    assert.ok(at(GROUND_R) < 0.005, `and nothing is left at the ground's rim, which never shows (half-size ${r}: ${at(GROUND_R).toFixed(4)})`);
  }
});

test('the shadow is never deeper than under the bag: towards the lamp, where the ground is lit more, it stays whole', () => {
  const cen = [0, 11, 0], g = groundShadow(keyLight(cen, 15), cen);
  assert.equal(groundShade(g, behind(cen, -10)), 1);
  for (let d = -40; d <= 0; d += 5) assert.ok(groundShade(g, behind(cen, d)) <= 1, `${d}`);
  assert.ok(g.ref > 0, 'the lamp does light the ground under the bag');
});

test('just past the stand the shadow is about as deep as it was when it was the same all over', () => {
  // the stand's rim is between 1 and 1.5 half-sizes from the middle, and the shadow was 0.13 deep everywhere
  for (const [cen, r] of BAGS) for (const rim of [1, 1.25, 1.5]) {
    const deep = FLOOR_SHADE * groundShade(groundShadow(keyLight(cen, r), cen), behind(cen, rim * r));
    assert.ok(Math.abs(deep - 0.13) < 0.025, `half-size ${r}, ${rim} of them behind: ${deep.toFixed(3)}`);
  }
});

test("the lamp's cone takes in the whole bag: its edge is lit within a tenth of what the middle of the cone is", () => {
  // three.js fades a spot's light smoothly from the middle of its cone to nothing at the cone's edge
  const edge = Math.cos((KEY.cone * Math.PI) / 180);
  for (const r of [8, 15, 25, 40]) {
    const t = (Math.cos(Math.atan(r / (3 * r + 10))) - edge) / (1 - edge);
    assert.ok(t * t * (3 - 2 * t) > 0.9, `half-size ${r}: ${(t * t * (3 - 2 * t)).toFixed(3)}`);
  }
});

test("the ground's shader is three.js's own, with the shadow's depth multiplied by the lamp's light there", () => {
  const sh = { vertexShader: THREE.ShaderLib.shadow.vertexShader, fragmentShader: THREE.ShaderLib.shadow.fragmentShader, uniforms: { opacity: { value: 1 } } };
  const u = groundUniforms();
  fadeGroundShadow(sh, u);
  assert.ok(sh.fragmentShader.includes('opacity * ( 1.0 - getShadowMask() ) * min( keyLit, 1.0 )'), 'the depth is multiplied');
  assert.ok(!sh.fragmentShader.includes('opacity * ( 1.0 - getShadowMask() ) )'), "three.js's own line is replaced");
  assert.match(sh.vertexShader, /vGroundAt = \( modelMatrix \* vec4\( transformed, 1\.0 \) \)\.xyz;/);
  // the same sum as groundShade: the cone, the fall-off with distance, and how squarely the light meets level ground
  for (const part of ['smoothstep( keyCone, 1.0, dot( - keyDir, keyAim ) )', 'pow( clamp( 1.0 - keyFar / keyReach, 0.0, 1.0 ), keyFall )', 'max( keyDir.y, 0.0 ) / keyRef']) {
    assert.ok(sh.fragmentShader.includes(part), part);
  }
  for (const name of ['keyAt', 'keyAim', 'keyCone', 'keyReach', 'keyFall', 'keyRef']) {
    assert.equal(sh.uniforms[name], u[name], name + ' is the very value the script sets');
    assert.match(sh.fragmentShader, new RegExp(`uniform (vec3|float) ${name};`));
  }
  assert.equal(sh.uniforms.opacity.value, 1, "three.js's own values stay");
});

test('where three.js’s shader no longer reads as it did, the edit says so rather than leave the shadow as deep all over', () => {
  const plain = { vertexShader: 'void main() {}', fragmentShader: 'void main() {}', uniforms: {} };
  assert.throws(() => fadeGroundShadow(plain, groundUniforms()), /shadow shader/);
  const half = { vertexShader: THREE.ShaderLib.shadow.vertexShader, fragmentShader: 'void main() {}', uniforms: {} };
  assert.throws(() => fadeGroundShadow(half, groundUniforms()), /shadow shader/);
});

test('the shader is given the lamp as it stands for the bag', () => {
  const cen = [2, 11, -1], k = keyLight(cen, 15), u = groundUniforms();
  setGroundShadow(u, k, cen);
  assert.deepEqual(u.keyAt.value.toArray(), k.position);
  const aim = u.keyAim.value.toArray();
  assert.ok(Math.abs(Math.hypot(...aim) - 1) < 1e-9, 'which way it points, one long');
  cen.forEach((v, i) => assert.ok(Math.abs(k.position[i] + aim[i] * (3 * 15 + 10) - v) < 1e-9, "at the bag's middle"));
  assert.equal(u.keyReach.value, k.distance);
  assert.equal(u.keyFall.value, k.decay);
  assert.equal(u.keyCone.value, Math.cos((KEY.cone * Math.PI) / 180));
  assert.equal(u.keyRef.value, groundShadow(k, cen).ref);
});

test('the script lights the bag with that lamp, soft-shadowed, and lays the ground it reaches', () => {
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /renderer\.shadowMap\.type=THREE\.VSMShadowMap/);
  assert.match(main, /new THREE\.CircleGeometry\(GROUND_R,/);
  assert.match(main, /R3\.ground\.position\.y=GROUND_Y;/);
  assert.match(main, /const k=keyLight\(\[shut\.cen\.x,shut\.cen\.y,shut\.cen\.z\],/);
  for (const part of ['position', 'distance', 'decay', 'intensity', 'near']) assert.ok(main.includes('k.' + part), 'the lamp is given its ' + part);
  assert.ok(main.includes('const rim=new THREE.DirectionalLight(0xffffff,RIM.light);rim.position.set(...dirOf(RIM.az,RIM.el).map(v=>v*100));'), 'and the light from behind is the studio\'s');
  assert.ok(main.includes('new THREE.SpotLight(0xfff6ea,1,0,KEY.cone*Math.PI/180,1,1)'), "the lamp's cone is the studio's too");
});

test("the script fades the ground's shadow with the lamp's light, set again for each bag", () => {
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes('new THREE.ShadowMaterial({opacity:FLOOR_SHADE})'), 'as deep as the studio says');
  assert.match(main, /floor\.onBeforeCompile=sh=>fadeGroundShadow\(sh,floorU\)/);
  assert.match(main, /setGroundShadow\(R3\.floorU,k,\[shut\.cen\.x,shut\.cen\.y,shut\.cen\.z\]\)/);
});
