// The bag in 3D, rebuilt from the design on every change (and on every frame of a drag).
//
// What makes it look made rather than drawn: panels bow out a little between their seams, more in soft leathers,
// and wander a little across that bow, as leather does; a flap throws a band of shade on the front beside its edge,
// and fittings stand in a patch of shade; seams and cut edges are rounded, painted beads; the back runs on over a
// fold into the lid and over a soft roll into the flap, one sheet of leather that bends as the bag opens (pliable.js),
// with its fittings riding on it; a bag of soft leather with an open top settles as it stands (slouch.js); inside are the lining, the maker's label and the pocket; handles are wrapped round rings held by leather loops; the twist-lock has a turn piece that passes
// through a slotted plate; stitches are plump, slanted thread; and the bag sits in its own soft contact shadow.
// A part can be leather (its grain, shine and clear coat) or crochet (thick, soft-edged and unstitched), from
// the same materials as the samples; the bobbles of bobble stitch stand on their pieces as shapes of their own.
//
// Lengths are in cm: x across the bag, y up, z out of the front; the base sits on y = 0.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { MAT, isCrochet, hasFlap, leatherOf, thickOf } from './data.js';
import { roundPoly, subPath } from './geometry.js';
import { geo, flapOutline, flapStitch, frontStitch, backStitch, springPoint, topPath, sidePath, topAt, logoPlace, hasChain } from './pattern.js';
import { leatherMaterial, bobbleMaterial, bobbleShadowMaterial, disposeMaterial, withUv2, withWear, burnishes } from './leather-material.js';
import { EDGE, edgeWear, bandWear } from './burnish.js';
import { BOBBLE, bobbleSites, bobbleMeshes, placeBobbles } from './bobbles.js';
import { SHADOW_Y, KEY, dirOf } from './studio.js';
import { sheetProfile, pliableSheet, sheetRows, sheetGeometry, softness } from './pliable.js';
import { slackOf, slouch, slump } from './slouch.js';
import { panelGeometry, patchGeometry, gussetGeometry, wallGeometry, beadGeometry, beadCap, bandGeometry, bandFrames, bulge, gussetBow, pathFrame, pathWalk, densify, splitAt, cmUV, quiltLift, quiltLines, spanAt, swell, yRange, waviness, wallRipple, WAVE, waveDepth, edgeBand, creased, pillowed } from './shapes3d.js';

/* ---------- materials, kept from one build to the next ---------- */
const MATS = new Map();
function keep(key, make) {
  let m = MATS.get(key);
  if (!m) {
    m = make();
    m.userData.kept = true;
    MATS.set(key, m);
  }
  m.userData.used = true;
  return m;
}
// after a build, free the kept materials it did not use
function freeUnused() {
  for (const [k, m] of MATS) {
    if (m.userData.used) m.userData.used = false;
    else {
      disposeMaterial(m);
      MATS.delete(k);
    }
  }
}
// Free what a model no longer uses: its geometry, and any material that is not kept for the next build.
export function disposeTree(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.isInstancedMesh) o.dispose();
    for (const m of o.material ? [].concat(o.material) : []) if (!m.userData.kept) disposeMaterial(m);
  });
  root.clear();
}

const lin = (c) => new THREE.Color(c).convertSRGBToLinear();
// a colour made lighter (amt > 0) or darker (amt < 0), as an rgb() string
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
const HW = { gold: '#dcb862', silver: '#d6d8dc', gunmetal: '#66686d', rose: '#e2a892' };
const LINING_COL = { pigskin: '#cfa47c', canvas: '#e3d8c3' };

// A fabric lining's surface, as a pale grey picture that tints the lining's colour and bumps the light: a plain
// weave for canvas (eight threads to the repeat), a soft nap for microsuede. One repeat is size cm.
const fabricCanvas = {};
function fabricTexture(kind) {
  let c = fabricCanvas[kind];
  if (!c) {
    const N = 64, x = (c = fabricCanvas[kind] = document.createElement('canvas')).getContext('2d');
    c.width = c.height = N;
    x.fillStyle = '#e4e4e4';
    x.fillRect(0, 0, N, N);
    if (kind === 'canvas') {
      for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
        const over = (i + j) % 2;
        x.fillStyle = over ? '#f6f6f6' : '#cfcfcf';
        if (over) x.fillRect(i * 8, j * 8 + 1, 8, 6);
        else x.fillRect(i * 8 + 1, j * 8, 6, 8);
      }
    } else {
      let s = 9;
      const R = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
      for (let i = 0; i < 900; i++) { x.fillStyle = R() > 0.5 ? 'rgba(255,255,255,.25)' : 'rgba(0,0,0,.09)'; x.fillRect(R() * N, R() * N, 1 + R() * 2, 1); }
    }
  }
  const t = new THREE.CanvasTexture(c), size = kind === 'canvas' ? 1.3 : 2;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / size, 1 / size);
  t.anisotropy = 4;
  t.encoding = THREE.sRGBEncoding;
  return t;
}

/* ---------- the logo artwork, drawn once per style (and again once the web fonts have loaded) ---------- */
const logoCache = {};
export function logoCanvas(style) {
  if (logoCache[style]) return logoCache[style];
  const wide = style === 'word', c = document.createElement('canvas');
  c.width = wide ? 1536 : 512;
  c.height = wide ? 256 : 512;
  const x = c.getContext('2d'), W = c.width, H = c.height;
  x.fillStyle = '#000';
  x.fillRect(0, 0, W, H);
  x.fillStyle = x.strokeStyle = '#fff';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const t = (txt, font, y = H / 2) => { x.font = font; x.fillText(txt, W / 2, y); };
  if (style === 'serif') t('H&C', 'italic 700 250px "Playfair Display", Georgia, serif', H * 0.53);
  else if (style === 'script') t('H&C', '300px "Great Vibes", cursive', H * 0.55);
  else if (style === 'block') { x.letterSpacing = '8px'; t('H&C', '340px "Bebas Neue", Impact, sans-serif', H * 0.55); }
  else if (style === 'mono') { x.lineWidth = 46; x.beginPath(); x.arc(W / 2, H / 2, 190, 0.55, Math.PI * 2 - 0.55); x.stroke(); t('H', '700 290px Cinzel, Georgia, serif', H * 0.54); }
  else if (style === 'badge') {
    x.lineWidth = 16; x.beginPath(); x.arc(W / 2, H / 2, 235, 0, 7); x.stroke();
    x.lineWidth = 5; x.beginPath(); x.arc(W / 2, H / 2, 160, 0, 7); x.stroke();
    t('H&C', '700 150px Cinzel, Georgia, serif', H * 0.53);
    x.font = '700 48px Cinzel, Georgia, serif';
    const ring = (txt, start, dir) => {
      const r = 198, step = 0.155, a0 = start - (dir * step * (txt.length - 1)) / 2;
      [...txt].forEach((ch, i) => { const a = a0 + dir * step * i; x.save(); x.translate(W / 2 + r * Math.cos(a), H / 2 + r * Math.sin(a)); x.rotate(a + (dir * Math.PI) / 2); x.fillText(ch, 0, 0); x.restore(); });
    };
    ring('HOOK & CHAIN', -Math.PI / 2, 1);
    ring('HANDMADE', Math.PI / 2, -1);
  } else if (style === 'word') { x.letterSpacing = '22px'; t('HOOK & CHAIN', '700 170px Cinzel, Georgia, serif', H * 0.54); }
  return (logoCache[style] = { c, asp: W / H });
}
// the web fonts have arrived: draw the logos again, and drop the materials made from the old drawings
export function resetLogos() {
  for (const k in logoCache) delete logoCache[k];
  for (const [k, m] of MATS) if (k.startsWith('logo|')) { disposeMaterial(m); MATS.delete(k); }
}

/* ---------- the soft shadow right under the bag, and under a fitting that stands on it ---------- */
// what darkens the leather or the stand under something w by d (round: w across), fading over m beyond its edge
function contactMaterial(w, d, round, m) {
  return keep(`contact|${round ? 1 : 0}|${w.toFixed(1)}|${d.toFixed(1)}|${m}`, () => {
    const N = 256, c = document.createElement('canvas'), W = w + 2 * m, Dd = d + 2 * m;
    c.width = c.height = N;
    const x = c.getContext('2d'), img = x.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const px = ((i + 0.5) / N - 0.5) * W, pz = ((j + 0.5) / N - 0.5) * Dd;
      let sd;
      if (round) sd = Math.hypot(px, pz) - w / 2;
      else {
        const qx = Math.abs(px) - w / 2, qz = Math.abs(pz) - d / 2;
        sd = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
      }
      const f = Math.max(0, Math.min(1, sd / m));
      img.data[(j * N + i) * 4 + 3] = Math.round(140 * (1 - f) * (1 - f));
    }
    x.putImageData(img, 0, 0);
    return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false });
  });
}

/* ---------- saddle stitches ---------- */
// lines: { pts: [[x, y, z]...], n: [x, y, z] or ns: one normal per point, closed }. A stitch every pitch cm
// along each, slanted as a pricking iron slants them. Where each goes: its middle, which way it lies (along it,
// across it) and which way the surface faces there.
function stitchSites(lines, pitch) {
  const sites = [], A = new THREE.Vector3(), B = new THREE.Vector3(), n0 = new THREE.Vector3(), n1 = new THREE.Vector3();
  for (const ln of lines) {
    const pts = ln.closed ? [...ln.pts, ln.pts[0]] : ln.pts, ns = ln.ns && (ln.closed ? [...ln.ns, ln.ns[0]] : ln.ns);
    let carry = pitch / 2;
    for (let i = 1; i < pts.length; i++) {
      A.fromArray(pts[i - 1]);
      B.fromArray(pts[i]);
      const len = A.distanceTo(B);
      if (!(len > 1e-6)) continue;
      const dir = B.clone().sub(A).divideScalar(len);
      if (ns) { n0.fromArray(ns[i - 1]); n1.fromArray(ns[i]); } else n0.fromArray(ln.n);
      let s = carry;
      for (; s < len; s += pitch) {
        const n = ns ? n0.clone().lerp(n1, s / len).normalize() : n0.clone().normalize();
        const along = dir.clone().addScaledVector(n, -dir.dot(n)).normalize().applyAxisAngle(n, 0.42);
        sites.push({ p: A.clone().addScaledVector(dir, s), along, across: new THREE.Vector3().crossVectors(along, n), n });
      }
      carry = s - len;
    }
  }
  return sites;
}
// one piece for all the stitches (or their seats) of a row: `shape` drawn at each site as `place` puts it there
function sewn(sites, shape, mat, place) {
  const im = new THREE.InstancedMesh(shape, mat, sites.length), m4 = new THREE.Matrix4(), box = new THREE.Box3();
  sites.forEach((s, i) => { im.setMatrixAt(i, place(m4, s)); box.expandByPoint(s.p); });
  // bounds for the whole row, so it is culled (and the camera fitted) by where the stitches are, not the one shape
  box.expandByScalar(0.3);
  im.geometry.boundingBox = box;
  im.geometry.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  return im;
}
// the stitches themselves, standing out of the surface
function stitches(sites, pitch, mat) {
  const sc = new THREE.Vector3(0.05, pitch * 0.42, 0.032);
  const im = sewn(sites, new THREE.SphereGeometry(1, 6, 4), mat, (m4, s) => m4.makeBasis(s.across, s.along, s.n).scale(sc).setPosition(s.p));
  im.name = 'stitches';
  im.receiveShadow = true;
  return im;
}
// A stitch pulls the leather in under it: laid on the surface with nothing under them, stitches read as beads strung
// along the seam. So each sits in a seat of soft shade, `wide` across and `long` pitches along (long enough to meet
// the next, so a row's seats join into the line the thread has drawn into the leather), as deep as `shade` at its
// middle. It lies between the leather and the stitch's middle (which is `rise` above the leather), and on a face the
// lamp lights it lies `throwTo` of the lamp's slant to the side away from the lamp, as the stitch's own shadow would.
const SEAT = { wide: 0.26, long: 1.3, shade: 0.34, throwTo: 0.03 };
let seatCanvas;
function seatMaterial() {
  return keep('seat', () => {
    if (!seatCanvas) {
      const N = 64, x = (seatCanvas = document.createElement('canvas')).getContext('2d');
      seatCanvas.width = seatCanvas.height = N;
      const g = x.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.3, 'rgba(0,0,0,.9)');
      g.addColorStop(0.65, 'rgba(0,0,0,.35)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, N, N);
    }
    return new THREE.MeshBasicMaterial({ color: 0x000000, map: new THREE.CanvasTexture(seatCanvas), transparent: true, opacity: SEAT.shade, depthWrite: false, toneMapped: false });
  });
}
const LAMP = new THREE.Vector3(...dirOf(KEY.az, KEY.el));
function stitchSeats(sites, pitch, rise) {
  const sc = new THREE.Vector3(SEAT.wide, pitch * SEAT.long, 1), at = new THREE.Vector3();
  const im = sewn(sites, new THREE.PlaneGeometry(1, 1), seatMaterial(), (m4, s) => {
    const lit = LAMP.dot(s.n);
    at.copy(s.p).addScaledVector(s.n, -rise / 2);
    if (lit > 0) at.addScaledVector(LAMP, -SEAT.throwTo).addScaledVector(s.n, SEAT.throwTo * lit);
    return m4.makeBasis(s.across, s.along, s.n).scale(sc).setPosition(at);
  });
  im.name = 'stitch seats';
  im.userData.nofit = true;
  return im;
}

/* ---------- the bag ---------- */
// Build the design st into group, after freeing what was there. Returns { strapTop: where the strap or handle
// peaks (for its drag handle) or null; pose(v): set how far the bag is open, from 0 closed to 1 open; opens: what
// opening does ('flap': the lid and flap lift, 'zip': the zip runs and the top parts, 'handles': the handles fall
// outwards, 'top': nothing moves, the top is already open) }.
export function buildBag(st, group) {
  disposeTree(group);
  const g = geo(st), flap = hasFlap(st.style), pouch = g.s === 'pouch', bucket = g.s === 'bucket';
  const e = st.edge / 10, D = g.D, H = g.H, W2 = g.Wt / 2, OFF = 0.012, backPart = flap ? 'flap' : 'body';
  const typeOf = (part) => leatherOf(st, part).t, isC = (part) => isCrochet(typeOf(part)), tk = (part) => thickOf(st, part) / 10;
  const q = st.quilt > 0 && !isC('body') ? st.quilt : 0; // crochet is never quilted
  // Leather that burnishes darkens towards its cut edges (burnish.js). burn: whether a part's leather does. worn: a
  // piece of that part is given its wear; cut(x, y, z) says which stretches of its outline are cut edges (all of
  // it, if not given). cellsFor: such a piece is meshed finely enough to show it, no cell wider than the burnish
  // reaches. The seams of a bag sewn edge to edge are cut edges; welted or turned, they are sewn inside the bag.
  const burn = (part) => burnishes(typeOf(part)), sewnIn = st.seamType !== 'edge';
  const worn = (geom, part, cut = null) => { if (burn(part)) edgeWear(geom, { cut }); return geom; };
  const cellsFor = (part, n, len) => (burn(part) ? Math.max(n, Math.ceil(len / EDGE.width)) : n);
  const add = (geom, m, cast = true, parent = group) => {
    const me = new THREE.Mesh(geom, m);
    me.castShadow = cast;
    me.receiveShadow = true;
    parent.add(me);
    return me;
  };
  // a hinge along x at height y and depth z: [the group to turn, the group to add to, in the bag's own coordinates].
  // feet: the two points it is held at, if what it is held by may settle (slouch.js sets it on the line between them)
  const hinge = (parent, y, z, feet = null) => {
    const seat = new THREE.Group(), turn = new THREE.Group(), inner = new THREE.Group();
    seat.position.set(0, y, z);
    inner.position.set(0, -y, -z);
    seat.userData.hinge = { feet };
    seat.add(turn);
    turn.add(inner);
    parent.add(seat);
    return [turn, inner];
  };
  const poses = [], ease = (u) => { const c = Math.max(0, Math.min(1, u)); return c * c * (3 - 2 * c); };
  // the fittings: polished metal, which mirrors the room. It takes more of the room than the leather does, so the
  // room shows in it as brightly as the lamp shows on the leather.
  const metal = keep('metal|' + st.hwFinish, () => new THREE.MeshStandardMaterial({ color: lin(HW[st.hwFinish] || HW.gold), metalness: 1, roughness: 0.13, envMapIntensity: 1.7 }));
  const zipTape = () => keep('zip|tape', () => new THREE.MeshStandardMaterial({ color: lin('#2a2521'), roughness: 0.85, side: THREE.DoubleSide }));
  // a part's material: leather, or crochet (side: seen from outside, or from both sides or from inside, for unlined crochet)
  const leather = (part, side = THREE.FrontSide) => { const L = leatherOf(st, part); return keep(`leather|${L.t}|${L.c}|${side}`, () => leatherMaterial(L.t, L.c, side)); };
  // the inside: the lining, or on an unlined bag the leather's flesh side, a shade paler. It lines a piece from
  // behind (BackSide); a pocket sewn to the lining shows its face (FrontSide).
  const liningCol = (part) => { const L = leatherOf(st, part); return LINING_COL[st.lining] || (st.lining === 'microsuede' ? shade(st.lcol, -0.3) : shade(L.c, L.t === 'vegtan' ? 0.3 : 0.12)); };
  // (own: a material of its own, for a skin that is drawn without shadow; one material drawn both ways is set up
  // again at every change from one way to the other)
  const lining = (part, side = THREE.BackSide, own = '') => {
    const c = liningCol(part), kind = st.lining;
    return keep(`lining|${kind}|${c}|${side}${own}`, () => {
      const m = new THREE.MeshStandardMaterial({ color: lin(c), roughness: kind === 'pigskin' ? 0.82 : 0.97, envMapIntensity: 0.4, side });
      if (kind === 'canvas' || kind === 'microsuede') { m.map = m.bumpMap = fabricTexture(kind); m.bumpScale = kind === 'canvas' ? 0.012 : 0.004; }
      return m;
    });
  };
  // Bobble stitch: its bobbles stand on a piece as shapes of their own (bobbles.js). A piece worked in it is noted
  // with its place on the bag, and whatever is laid on that place later (a handle's end, the flap, a lock, a logo
  // plate) marks the room it takes there: the bobbles are set last of all, clear of everything.
  const bobbled = [], taken = {}, reach = BOBBLE.a + 0.3;
  const room = (place, test) => { (taken[place] || (taken[place] = [])).push(test); };
  // the room a box takes (from z0 to z1 only if given), and the room over an outline in x and y; a bobble's reach is added
  const boxRoom = (x0, x1, y0, y1, z0 = -Infinity, z1 = Infinity) => (p) => p[0] > x0 - reach && p[0] < x1 + reach && p[1] > y0 - reach && p[1] < y1 + reach && p[2] > z0 - reach && p[2] < z1 + reach;
  const within = (pl, x, y) => { let c = false; for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) { const [xi, yi] = pl[i], [xj, yj] = pl[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  const polyRoom = (pl) => (p) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]].some(([i, j]) => within(pl, p[0] + i * reach, p[1] + j * reach));
  let mouthOf = null; // how far a pouch's sides part at (x, y) when its zip is open
  // a piece: its grain side out and the lining in; unlined crochet shows the same stitches inside. place: where on
  // the bag the piece is, if it carries bobbles when it is worked in bobble stitch (around: see bobbleSites)
  const shell = (geom, part, parent = group, place = null, around = null) => {
    if (place && typeOf(part) === 'bobble') bobbled.push({ geom, part, parent, place, around });
    if (isC(part) && st.lining === 'none') { add(geom, leather(part, THREE.DoubleSide), true, parent); return; }
    add(geom, leather(part), true, parent);
    add(geom, lining(part), false, parent);
  };
  // painted edges: the chosen edge paint, or a shade darker than the leather (burnished veg-tan darkens more)
  const edgePaint = (part) => {
    const L = leatherOf(st, part), c = st.edgeCol || shade(L.c, L.t === 'vegtan' ? -0.3 : -0.14);
    return keep('edge|' + c, () => new THREE.MeshPhysicalMaterial({ color: lin(c), roughness: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.35 }));
  };
  // a part's cut edge, as [material, radius]: a painted bead on leather, a round yarn edge on crochet
  const edgeOf = (part) => (isC(part) ? [leather(part), 0.5 * tk(part)] : [edgePaint(part), 0.9 * tk(part)]);
  // a bead along points, with rounded ends
  const bead = (pts, r, m, closed = false, parent = group, rise = r) => {
    add(beadGeometry(pts, r, closed), m, true, parent);
    if (!closed) for (const [from, end] of [[pts[1], pts[0]], [pts.at(-2), pts.at(-1)]]) add(beadCap(from, end, r, rise), m, true, parent);
  };
  // stitch lines, kept by the group they move with
  const lineSets = new Map([[group, []]]);
  const linesOf = (parent) => { if (!lineSets.has(parent)) lineSets.set(parent, []); return lineSets.get(parent); };
  const lines = linesOf(group);
  // a stitch line on a face: points in (x, y) lifted onto the face by zOf, which faces nz (1 front, -1 back)
  const onFace = (pts2, zOf, nz, closed = false, parent = group) => {
    const d = densify(pts2, 0.5, closed);
    linesOf(parent).push({ pts: d.map(([x, y]) => [x, y, zOf(x, y) + nz * OFF]), n: [0, 0, nz], closed });
  };

  // Inside a bag the light fades towards the bottom. Each inside surface gets a second skin that darkens what
  // is under it, more the lower it lies (its geometry must hold real heights in y).
  const shadeMat = keep('shade', () => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, blending: THREE.MultiplyBlending, transparent: true, depthWrite: false, toneMapped: false }));
  const shadeFace = keep('shade|face', () => new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.MultiplyBlending, transparent: true, depthWrite: false, toneMapped: false }));
  const dim = (geom, face = false) => {
    const p = geom.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const u = Math.max(0, Math.min(1, p.getY(i) / (0.85 * H))), m = 0.5 + 0.5 * u * u * (3 - 2 * u);
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = Math.pow(m, 2.2); // the colour is written out as sRGB, so m is what it multiplies by
    }
    geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const me = new THREE.Mesh(geom, face ? shadeFace : shadeMat);
    me.renderOrder = 2;
    me.userData.nofit = true;
    group.add(me);
  };

  // how far each panel bows out at (x, y): soft leathers and crochet more, a pouch most; quilting puffs on top of that
  // A rounded top: dome is true, spring how high the bag's sides run before its top curves in, topY(x) how high the
  // top edge is at x. On a flap bag the front stops a little under the back, below the strip that bends over the top.
  const dome = g.topR > 0, poly = g.front.poly, backPoly = g.back.poly, spring = g.front.spring, domeLid = dome && flap, topY = (x) => (dome ? topAt(g.back, x) : H);
  const minWH = Math.min(g.W, H), puffOf = (part) => MAT[typeOf(part)].puff;
  const frontPuff = pouch ? 0.05 * minWH : puffOf('body') * minWH, backPuff = pouch ? frontPuff : puffOf(backPart) * minWH;
  const fade = e + 0.6, qDepth = 0.05 * q, qFront = q ? quiltLift(poly, q, qDepth, fade) : null, qBack = isC(backPart) || !q ? null : quiltLift(backPoly, q, qDepth, fade);
  const frontB = bulge(poly, frontPuff), backB = bulge(backPoly, backPuff);
  // and across that bow a panel wanders a little, a soft leather more (shapes3d.js): the back not as the front does
  const waveOf = (part) => waveDepth(puffOf(part), minWH);
  const frontW = waviness(poly, waveOf('body')), backW = waviness(backPoly, waveOf(backPart), WAVE.len, [5.3, 2.9]);
  const frontZ = (x, y) => D / 2 + frontB(x, y) + frontW(x, y) + (qFront ? qFront(x, y) : 0);
  const backZ = (x, y) => -(D / 2 + backB(x, y) + backW(x, y) + (qBack ? qBack(x, y) : 0));
  // flap styles: the back + flap piece runs up the back, over a fold onto the top (the lid), over a fold at the
  // front and down over the front, lying on it as far out as the front bows (and over the tops of any quilting)
  const tF = tk('flap'), yTop = H + 0.75 * tF, gap = 1.5 * tF + (qFront ? qDepth : 0), yF = domeLid ? yTop : yTop - gap, r2 = 0.75 * tF;
  const fo = flapOutline(g).map(([x, y]) => [x, y + yF]), qFlap = q && flap && !isC('flap') ? quiltLift(fo, q, qDepth, fade) : null;
  // (it follows the front as the front wanders, with half as much wander of its own)
  const flapW = waviness(fo, 0.5 * waveOf('flap'), WAVE.len, [9.1, 4.4]);
  // A straight flap is soft. It turns over the front in a roll, not a crease: rounder in a softer leather (r1), and
  // never so tight that the front's top edge would show through it. So it leaves the roll standing a little off the
  // front (stand), and falls back to lie on it within a few centimetres (fall). And nothing holds its free corners
  // to the front: they stand off it a millimetre or two more, a soft leather's further, most at the corners
  // themselves and not at all along the fold or down the middle.
  const hangs = flap && !domeLid, rim = hangs ? edgeOf('body')[1] : 0, r1 = hangs ? Math.max(gap + 0.1 + 18 * puffOf('flap'), rim + 0.375 * tF + 0.02) : gap;
  // (the middle of the roll may lie this far behind the front's face, and the roll still clear that edge by 0.2 mm)
  const stand = hangs ? Math.max(0, r1 - gap - Math.sqrt(Math.max(0, (r1 - 0.02 - rim) ** 2 - (r1 - 0.75 * tF - rim) ** 2))) : 0;
  const fall = Math.min(0.45 * g.F, 2 + 6 * stand), lifted = hangs ? 0.15 + 5 * puffOf('flap') : 0;
  const standAt = (y) => stand * (1 - ease((yTop - r1 - y) / fall));
  const cornerLift = (x, y) => lifted * (x / W2) ** 2 * Math.max(0, Math.min(1, (yF - y) / g.F)) ** 2;
  const flapZ = (x, y) => D / 2 + frontB(x, y) + frontW(x, y) + gap + flapW(x, y) + (qFlap ? qFlap(x, y) : 0) + (hangs ? standAt(y) + cornerLift(x, y) : 0);
  // The shade the flap throws close under its cut edge, on the front it lies on (shapes3d.js: edgeBand): one more
  // skin that darkens what is under it, which clears as the flap lifts. edge: the cut edge, as [x, y] points.
  const flapShade = (edge) => {
    const [y0, y1] = yRange(poly), onFront = (x, y) => { if (!(y > y0 + 0.1 && y < y1 - 0.1)) return false; const [lo, hi] = spanAt(poly, y); return x > lo + 0.12 && x < hi - 0.12; };
    const b = edgeBand(edge, (x, y) => within(fo, x, y), onFront), n = b.pts.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), geom = new THREE.BufferGeometry();
    b.pts.forEach(([x, y], i) => pos.set([x, y, frontZ(x, y) + 0.02], i * 3));
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geom.setIndex(b.idx);
    const me = new THREE.Mesh(geom, shadeFace);
    me.name = 'flap shade';
    me.renderOrder = 2;
    me.userData.nofit = true;
    group.add(me);
    let was = -1;
    poses.push((v) => {
      const k = 1 - ease((v - 0.1) / 0.25); // gone by the time the flap is a quarter of the way up
      if (k === was) return;
      was = k;
      for (let i = 0; i < n; i++) col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = Math.pow(1 - (1 - b.shade[i]) * k, 2.2); // written out as sRGB, as in dim
      geom.attributes.color.needsUpdate = true;
    });
  };
  // A patch of shade under a fitting that stands on the leather (a handle's loop, the lock's plate), w by d and
  // fading over m beyond that: the fitting sits in it instead of floating on the leather. It lies in x and y,
  // facing +z, about the origin: turn and move its geometry to where the fitting is.
  const contact = (w, d, m, parent) => {
    const me = new THREE.Mesh(new THREE.PlaneGeometry(w + 2 * m, d + 2 * m), contactMaterial(w, d, false, m));
    me.name = 'contact shade';
    me.renderOrder = 1;
    me.userData.nofit = true;
    parent.add(me);
    return me.geometry;
  };
  const R1 = g.W / 2, R2 = g.Wt / 2, rAt = (y) => R1 + ((R2 - R1) * y) / H;
  const qWall = q && bucket ? quiltLift([[-Math.PI * R1, 0], [Math.PI * R1, 0], [Math.PI * R2, H], [-Math.PI * R2, H]], q, qDepth, fade) : null;
  // a bucket's wall wanders too, in waves that go round it; wallOut: how far it stands out u cm round from the
  // front and y up, with its quilting
  const wallDepth = 1.6 * waveOf('body'), wallW = (u, y) => wallDepth * wallRipple(u / rAt(y), y / H), wallOut = (u, y) => wallW(u, y) + (qWall ? qWall(u, y) : 0);
  const fine = (n, len) => (q ? Math.ceil(len / 0.4) : n); // quilted panels need a finer grid for their puffs
  // A bag of soft leather with an open top settles as it stands (slouch.js): everything built below moves with it,
  // in one smooth move, once it is all built. A flap bag's lid holds its top, and a pouch is held by its zip. The
  // body's leather says how far it settles, and the gusset's own how far the gusset folds in.
  const give = (part) => slackOf(softness(puffOf(part)), isC(part) ? null : thickOf(st, part));
  const settled = flap || pouch ? null : slouch({ round: bucket, W: g.W, Wt: g.Wt, H, D, slack: give('body'), sides: give('sides') });
  // A straight-topped flap bag's back runs on as its lid and its flap: one sheet of leather, which bends (pliable.js).
  // P is that sheet from the side as it lies shut: over a tight fold at the top of the back, level along the lid,
  // over a roll at the front and down the front. runAt(v): how far along it a point of the flap lies whose height
  // on the hanging flap is (or, above the roll, would be) v; onSheet(x, s, off): the point of the leather x across
  // and s along, off cm proud of it, with the way the leather faces there; lidAt(x, z): how far the lid has settled
  // at (x, z), measured upwards.
  let sheet = null, P = null, runAt = null, onSheet = null, lidAt = null;
  if (flap && !domeLid) {
    const puff = puffOf('flap'), yTip = yF - g.F;
    P = sheetProfile({ y0: H, z0: -D / 2, r2, lid: D + gap + stand - r1 - r2, r1, flap: g.F + gap - r1 });
    runAt = (v) => P.S - (v - yTip);
    // The lid settles a little between its edges, a soft leather's more: level along its sides, which rest on the
    // gusset, and where it runs into its folds; and like any panel it wanders a little.
    const zL = -D / 2 + r2, settle = (0.012 + 0.45 * puff) * D, lidW = waviness([[-W2, zL], [W2, zL], [W2, P.zA], [-W2, P.zA]], 0.5 * waveOf('flap'), WAVE.len, [3.7, 6.2]);
    const onLid = (x, s) => lidW(x, zL + s - P.L1) - settle * swell((x + W2) / g.Wt) * Math.sin((Math.PI * (s - P.L1)) / P.lid) ** 2;
    lidAt = (x, z) => onLid(x, P.L1 + z - zL);
    // how far the leather stands off the line P draws: nothing over the back fold, the lid's settling, then over the
    // roll into how far the flap stands off its plane (it lies on the front, as far out as the front bows)
    const proud = (x, s) => {
      if (s <= P.L1) return 0;
      if (s <= P.sA) return onLid(x, s);
      if (s < P.sB) return (flapZ(x, P.yA) - P.zF) * ease((s - P.sA) / (P.sB - P.sA));
      return flapZ(x, P.yA - (s - P.sB)) - P.zF;
    };
    onSheet = (x, s, off = 0) => { const [y, z, a] = P.at(s), n = proud(x, s) + off, c = Math.cos(a), sn = Math.sin(a); return { p: [x, y + n * c, z - n * sn], n: [0, c, -sn] }; };
    sheet = pliableSheet(P, { soft: softness(puff), half: W2 });
    group.add(sheet.group);
    poses.push((v) => sheet.pose(ease((v - 0.14) / 0.86)));
    room('front', polyRoom(fo)); // the flap lies over the front
  }
  // a rounded top's lid turns about a hinge; other styles have none
  let lid = group, flapG = group, lidP = null;
  if (domeLid) {
    // a rounded top opens in one piece, like a cap: the back creases where its curve springs, and everything above
    // that (the back's arch, the strip over the top and the flap) tips back together
    [lidP, lid] = hinge(group, g.back.spring, -D / 2);
    flapG = lid;
    poses.push((v) => { lidP.rotation.x = -2.3 * ease((v - 0.14) / 0.86); });
    room('front', polyRoom(fo));
  }

  if (bucket) {
    const slant = Math.hypot(H, R2 - R1);
    const wall = wallGeometry(R1, R2, H, { rows: q ? Math.ceil(H / 0.4) : cellsFor('body', 18, slant), lift: wallOut });
    // (its rim, its foot round the base and its back seam are cut edges; the base is turned under, out of sight)
    shell(worn(wall, 'body'), 'body', group, 'wall', (v) => 2 * Math.PI * (R1 + ((R2 - R1) * v) / slant));
    dim(wall);
    const base = new THREE.CircleGeometry(R1, 96), bu = base.attributes.uv;
    base.rotateX(Math.PI / 2); // faces down; its lining faces up, into the bag
    base.translate(0, 0.05, 0);
    for (let i = 0; i < bu.count; i++) bu.setXY(i, (bu.getX(i) - 0.5) * g.W, (bu.getY(i) - 0.5) * g.W);
    shell(base, 'sides');
    dim(base);
    const ring = (r, y, n = 160) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI; return [Math.sin(a) * r, y, Math.cos(a) * r]; });
    const [mS, rS] = edgeOf('sides'), [mB, rB] = edgeOf('body');
    bead(ring(R1, rS), rS, mS, true);
    bead(ring(R2, H), rB, mB, true);
    // stitching round the base and the top, and up the back seam (a crochet wall has none)
    const wallPt = (u, y, r0 = rAt(y)) => { const a = u / r0, r = r0 + wallOut(u, y) + OFF; return [[Math.sin(a) * r, y, Math.cos(a) * r], [Math.sin(a), 0, Math.cos(a)]]; };
    if (!isC('body')) {
      for (const y of [e, H - e]) {
        const r0 = rAt(y), n = Math.max(48, Math.round((2 * Math.PI * r0) / 0.5)), pts = [], ns = [];
        for (let i = 0; i < n; i++) { const [p, nn] = wallPt(-Math.PI * r0 + (2 * Math.PI * r0 * i) / n, y, r0); pts.push(p); ns.push(nn); }
        lines.push({ pts, ns, closed: true });
      }
      { const pts = [], ns = []; for (let k = 0; k <= 24; k++) { const y = e + ((H - 2 * e) * k) / 24, r = rAt(y) + wallOut(Math.PI * rAt(y), y) + OFF; pts.push([0, y, -r]); ns.push([0, 0, -1]); } lines.push({ pts, ns }); }
    }
    if (q) {
      const lo = rAt(e), hi = rAt(H - e);
      for (const seg of quiltLines([[-Math.PI * lo + e, e], [Math.PI * lo - e, e], [Math.PI * hi - e, H - e], [-Math.PI * hi + e, H - e]], q)) {
        const d = densify(seg, 0.5).map(([u, y]) => wallPt(u, y));
        lines.push({ pts: d.map((x) => x[0]), ns: d.map((x) => x[1]) });
      }
    }
  } else {
    // (a panel that settles follows its edge's curve: across, no cell of it is wider than a centimetre)
    const wide = Math.max(g.W, g.Wt), either = burn('body') || burn(backPart) ? 'body' : null;
    const nx = Math.max(fine(36, g.W), settled ? Math.ceil(wide) : 0, either ? Math.ceil(wide / EDGE.width) : 0), ny = Math.max(fine(28, H), either ? Math.ceil(H / EDGE.width) : 0);
    const frontG = panelGeometry(poly, { z: 0, dir: 1, nx, ny, lift: frontZ });
    // the back; under a rounded flap its arch moves with the lid, so it is a piece of its own
    const [backLow, backArch] = domeLid ? splitAt(backPoly, g.back.spring) : [backPoly, null], backOut = (x, y) => -backZ(x, y) - D / 2;
    const backG = panelGeometry(backLow, { z: -D / 2, dir: -1, nx, ny, lift: backOut });
    // Which of a panel's edges are cut: sewn edge to edge, all of them; with the seams sewn in, only its top edge,
    // from where a rounded top springs. A pouch is sewn and turned, and its top is a zip. Under a flap the back is
    // not cut along its top: it runs on into the lid (and a rounded lid's back creases there).
    const topOf = (side) => (dome ? side.spring : H), ys = g.back.spring;
    if (!pouch) {
      worn(frontG, 'body', sewnIn ? (x, y) => y > topOf(g.front) - 1e-3 : null);
      if (!flap) worn(backG, backPart, sewnIn ? (x, y) => y > topOf(g.back) - 1e-3 : null);
      else if (!sewnIn) worn(backG, backPart, (x, y) => y < (dome ? ys : H) - 1e-3);
    }
    if (backArch) {
      const arch = panelGeometry(backArch, { z: -D / 2, dir: -1, nx, ny: Math.max(fine(16, g.topR), cellsFor(backPart, 0, H - ys)), lift: backOut });
      if (!sewnIn) worn(arch, backPart, (x, y) => y > ys + 1e-3);
      shell(arch, backPart, lid, 'back');
    }
    shell(frontG, 'body', group, 'front');
    shell(backG, backPart, group, 'back');
    if (!pouch) { dim(frontG); dim(backG); }
    // the U from the top left (or where a rounded top springs), round the base, to the top right: the seam line
    const path = densify(dome ? sidePath(g.front) : poly, 1);
    // a pouch's rolled seam, its ends low domes level with the zip, not balls standing over it
    if (pouch) bead(path.map(([x, y]) => [x, y, 0]), D / 2 + 0.06, leather('body'), false, group, 0.25 * (D / 2 + 0.06));
    else {
      const gPuff = puffOf('sides') * Math.min(H, 2 * D) * 0.6;
      // (the gusset's two long edges are its seams; its two ends, at the top, are cut edges however it is sewn)
      const gus = worn(gussetGeometry(path, D, { puff: gPuff, nz: cellsFor('sides', 12, D) }), 'sides', sewnIn ? (x, y) => y > topOf(g.front) - 1e-3 : null);
      shell(gus, 'sides', group, 'gusset');
      dim(gus);
      // the seams: a painted bead where panel and gusset meet, a leather welt, (turned) only a softened corner,
      // or on a crochet panel the round ridge of its joining stitches
      const Rb = Math.max(g.R, 0.35), round = roundPoly(g.front.base, g.front.radii.map((r, i) => (g.front.base[i][1] === 0 ? Math.max(r, Rb) : r))), seam = dome ? subPath(round, springPoint(g.front, -1), springPoint(g.front, 1)) : round;
      for (const [z, part] of [[D / 2, 'body'], [-D / 2, backPart]]) {
        const pts = seam.map(([x, y]) => [x, y, z]);
        if (isC(part)) bead(pts, 0.45 * tk(part), leather(part));
        else if (st.seamType === 'welted' && !isC('sides')) bead(pts, 1.6 * tk(part), leather('sides'));
        else if (st.seamType === 'turned') bead(pts, 0.4 * tk(part), leather(part));
        else bead(pts, 0.9 * tk(part), edgePaint(part));
      }
      if (st.seamType !== 'turned' && !isC('sides')) {
        // the gusset's two rows of stitching, e in from each seam, ending where the panels' stitching turns
        const f = pathFrame(path), bow = gussetBow(f, gPuff), rows = path.map((p, i) => i).filter((i) => path[i][1] <= spring - e + 1e-6);
        for (const zs of [1, -1]) {
          const tt = zs > 0 ? 1 - e / D : e / D;
          lines.push({
            pts: rows.map((i) => { const d = bow(i, tt) + OFF; return [path[i][0] + f.out[i][0] * d, path[i][1] + f.out[i][1] * d, zs * (D / 2 - e)]; }),
            ns: rows.map((i) => [f.out[i][0], f.out[i][1], 0]),
          });
        }
      }
    }
    if (st.seamType !== 'turned' || pouch) {
      const fs = frontStitch(g, e);
      if (!isC('body')) onFace(fs, frontZ, 1, true);
      if (!isC(backPart)) {
        const bs = backStitch(g, e);
        if (domeLid) {
          const [l, r] = [-1, 1].map((sx) => springPoint(g.back, sx, e));
          onFace(subPath(bs, l, r), backZ, -1);
          onFace(subPath(bs, r, l), backZ, -1, false, lid);
        } else onFace(bs, backZ, -1, true);
      }
    }
    if (q) for (const seg of quiltLines(frontStitch(g, e), q)) onFace(seg, frontZ, 1);
    if (qBack) for (const seg of quiltLines(backStitch(g, e), q)) {
      const [a, b] = seg[0][1] < seg[1][1] ? seg : [seg[1], seg[0]], ys = g.back.spring;
      if (!domeLid || b[1] <= ys) onFace(seg, backZ, -1);
      else if (a[1] >= ys) onFace(seg, backZ, -1, false, lid);
      else { const c = [a[0] + ((b[0] - a[0]) * (ys - a[1])) / (b[1] - a[1]), ys]; onFace([a, c], backZ, -1); onFace([c, b], backZ, -1, false, lid); }
    }
    // the cut edge round a rounded top: over the front's curve, back along the end of the gusset, and over the
    // back's curve, easing round each corner; on a flap bag the back's curve is sewn into the lid, so it stops there
    const domeRim = () => {
      const arch = pathWalk([...topPath(g.front)].reverse()), rr = Math.min(0.5, D / 4), n = Math.ceil((arch.len - 2 * rr) / 0.4), S = springPoint(g.front, 1), out = [];
      const turn = (a, c, b) => { for (let i = 1; i < 5; i++) { const t = i / 5; out.push([0, 1, 2].map((d) => (1 - t) ** 2 * a[d] + 2 * t * (1 - t) * c[d] + t * t * b[d])); } };
      const over = (z, dir) => { for (let i = 0; i <= n; i++) { const { x, y } = arch.at(rr + ((arch.len - 2 * rr) * i) / n); out.push([dir * x, y, z]); } };
      const near = arch.at(arch.len - rr), F = D / 2;
      if (flap) { out.push([-S[0], S[1], -F], [-S[0], S[1], F - rr]); turn([-S[0], S[1], F - rr], [-S[0], S[1], F], [-near.x, near.y, F]); }
      over(F, 1);
      turn([near.x, near.y, F], [S[0], S[1], F], [S[0], S[1], F - rr]);
      out.push([S[0], S[1], F - rr]);
      if (flap) { out.push([S[0], S[1], -F]); return out; }
      out.push([S[0], S[1], rr - F]);
      turn([S[0], S[1], rr - F], [S[0], S[1], -F], [near.x, near.y, -F]);
      over(-F, -1);
      turn([-near.x, near.y, -F], [-S[0], S[1], -F], [-S[0], S[1], rr - F]);
      out.push([-S[0], S[1], rr - F], [-S[0], S[1], F - rr]);
      turn([-S[0], S[1], F - rr], [-S[0], S[1], F], [-near.x, near.y, F]);
      return out;
    };

    if (dome && !pouch) { const [mR, rR] = edgeOf('body'); bead(domeRim(), rR, mR, !flap); }
    if (domeLid) {
      // the strip over the top, and the flap, joined along the curve like the bag's other seams
      const [mE, rE] = isC('flap') ? [leather('flap'), 0.5 * tF] : [edgePaint('flap'), 0.55 * tF], lift = yTop - H, zF = D / 2 + gap;
      // (the strip runs on a little past the curve, down to the head of the gusset, as its pattern piece does)
      const past = Math.max(0, g.back.spring - spring - 1.2 * tF), over = densify([springPoint(g.back, 1, 0, past), ...topPath(g.back), springPoint(g.back, -1, 0, past)], 0.5).map(([x, y]) => [x, y + lift]), strip = gussetGeometry(over, D + gap, { nz: cellsFor('flap', 12, D + gap) });
      strip.translate(0, 0, gap / 2);
      // (its two long edges are seams, to the back's arch and to the flap; its two ends are cut)
      shell(worn(strip, 'flap', sewnIn ? (x, y, z) => z > -D / 2 + 1e-3 && z < zF - 1e-3 : null), 'flap', lid, 'lid');
      const dense = !!qFlap, seamR = (isC('flap') ? 0.45 : st.seamType === 'welted' ? 1.6 : st.seamType === 'turned' ? 0.4 : 0.9) * tF, seamM = isC('flap') || st.seamType !== 'edge' ? leather('flap') : mE;
      // (the flap is sewn to the strip along the curve, and hangs free from where the curve springs)
      const free = springPoint(g.back, 1)[1] + lift, [fy0, fy1] = yRange(fo);
      const flapP = panelGeometry(fo, { z: 0, dir: 1, nx: dense ? Math.ceil(g.Wt / 0.4) : cellsFor('flap', 36, g.Wt), ny: dense ? Math.ceil(g.F / 0.4) : cellsFor('flap', 22, fy1 - fy0), lift: flapZ });
      shell(worn(flapP, 'flap', sewnIn ? (x, y) => y < free + 1e-3 : null), 'flap', lid, 'flap');
      for (const z of [-D / 2, zF]) bead(over.map(([x, y]) => [x, y, z]), seamR, seamM, false, lid);
      for (const [x, y] of [over[0], over.at(-1)]) bead([[x, y, -D / 2], [x, y, zF]], rE, mE, false, lid);
      // the flap's own cut edge: down one side, round the bottom and up the other
      const at = (sx) => { const [x, y] = springPoint(g.back, sx); return [x, y + lift]; };
      const cut = densify(subPath(fo, at(-1), at(1)), 0.5);
      bead(cut.map(([x, y]) => [x, y, flapZ(x, y) - 0.5 * tF]), rE, mE, false, lid);
      flapShade(cut);
      if (!isC('flap')) {
        const fl = flapStitch(g, e).map(([x, y]) => [x, y + yF]);
        if (st.seamType !== 'turned') {
          onFace(fl, flapZ, 1, true, lid);
          const f = pathFrame(over);
          for (const z of [e - D / 2, zF - e]) linesOf(lid).push({ pts: over.map(([x, y], i) => [x + f.out[i][0] * OFF, y + f.out[i][1] * OFF, z]), ns: f.out.map(([x, y]) => [x, y, 0]) });
        } else onFace(subPath(fl, ...[-1, 1].map((sx) => { const [x, y] = springPoint(g.back, sx, e); return [x, y + lift]; })), flapZ, 1, false, lid);
        if (qFlap) for (const seg of quiltLines(fl, q)) onFace(seg, flapZ, 1, false, lid);
      }
    } else if (dome) { /* an open or zipped top: its edge is done above, or by the zip */ } else if (!flap && !pouch) {
      // the open top's cut edge, all round
      const rr = Math.min(0.5, D / 4), rim = roundPoly([[-W2, -D / 2], [W2, -D / 2], [W2, D / 2], [-W2, D / 2]], [rr, rr, rr, rr]), [mR, rR] = edgeOf('body');
      bead(rim.map(([x, z]) => [x, H, z]), rR, mR, true);
    } else if (flap) {
      // The sheet's grid: fine the way it bends, with rows through the points of the flap's outline, so its edge
      // follows the rounded corners. Its uv is the leather's own centimetres: x across, and along it the height
      // each point has (or would have) on the hanging flap, so the grain runs on over the lid without a break.
      const dense = !!qFlap, rows = sheetRows(P, dense ? 0.4 : 0.45, fo.map(([, y]) => runAt(y)).filter((v) => v > P.sB));
      const nx = 2 * Math.max(12, Math.ceil(g.Wt / (dense ? 0.8 : 1.5))), tip = yF - g.F;
      const span = (v) => (v > P.S - g.F ? spanAt(fo, Math.max(tip, tip + P.S - v)) : [-W2, W2]);
      // bobbles stand on the level lid and on the hanging flap, a bobble's reach clear of the folds between them
      const keepOff = BOBBLE.b + BOBBLE.clear, placeOf = (p) => { const [v] = P.locate(p[1], p[2]); return v < P.L1 + keepOff ? null : v < P.sA - keepOff ? 'lid' : v < P.sB + keepOff ? null : 'flap'; };
      const skin = sheetGeometry(rows, nx, span, (x, v) => onSheet(x, v).p, (x, v) => [x, tip + P.S - v]);
      if (typeOf('flap') === 'bobble') bobbled.push({ geom: skin, part: 'flap', parent: sheet.group, place: placeOf, around: null });
      // (its first row lies on the top of the back, where the leather runs on: every other edge of it is cut)
      { const [by, bz] = P.at(0); worn(skin, 'flap', (x, y, z) => Math.hypot(y - by, z - bz) > 1e-3); }
      // Its two sides are two skins on the one shape, in unlined crochet too. The inside throws a shadow, as the
      // grain side does, but takes none: the shadow is a blurred one, which inside a curve takes the leather round
      // a spot for something in front of it, and would darken the inside of the bent flap in ragged bands.
      // The grain side is drawn before the rest of the bag: pieces of one leather are drawn in the order they were
      // made, the front first, and a flap drawn after the front costs the lighting of all the front it hides, then
      // its own (a fifth of a drawing where there is no graphics card). Drawn first, it hides that before it is lit.
      add(skin, leather('flap'), true, sheet.group).renderOrder = -1;
      add(skin, isC('flap') && st.lining === 'none' ? leather('flap', THREE.BackSide) : lining('flap', THREE.BackSide, '|bare'), true, sheet.group).receiveShadow = false;
      // the piece's cut edge, at the middle of its thickness: from the top of the back along one side of the lid,
      // down and round the flap, and back along the other side
      const mid = 0.5 * tF, [mE, rE] = isC('flap') ? [leather('flap'), 0.5 * tF] : [edgePaint('flap'), 0.55 * tF];
      const cut = densify([...fo.slice(1), fo[0]], 0.5), sides = rows.filter((v) => v < P.S - g.F - 1e-6);
      const edge = [...sides.map((v) => [W2, v]), ...cut.map(([x, y]) => [x, runAt(y)]), ...sides.reverse().map((v) => [-W2, v])].map(([x, v]) => onSheet(x, v, -mid).p);
      add(beadGeometry(edge, rE, false, 8, 6), mE, true, sheet.group);
      for (const [from, end] of [[edge[1], edge[0]], [edge.at(-2), edge.at(-1)]]) add(beadCap(from, end, rE), mE, true, sheet.group);
      flapShade(cut);
      // the flap's stitching: down one side, round the bottom and up the other
      if (!isC('flap')) {
        const fl = flapStitch(g, e).map(([x, y]) => [x, y + yF]);
        const sew = (pts2) => { const d = densify(pts2, 0.5).map(([x, y]) => onSheet(x, runAt(y), OFF)); linesOf(sheet.group).push({ pts: d.map((o) => o.p), ns: d.map((o) => o.n) }); };
        sew(subPath(fl, fl[1], fl[0]));
        if (qFlap) for (const seg of quiltLines(fl, q)) sew(seg);
      }
      // under the lid: the cut top edge of the front and the gusset, which shows when the bag is open
      const rr = Math.min(0.5, D / 4), [mR, rR] = edgeOf('body'), yr = H - rR, rim = [[-W2, yr, -D / 2 + r2]];
      for (const sx of [-1, 1]) for (let i = 0; i <= 6; i++) { const a = sx < 0 ? Math.PI - (Math.PI / 2) * (i / 6) : Math.PI / 2 - (Math.PI / 2) * (i / 6); rim.push([sx * (W2 - rr) + rr * Math.cos(a), yr, D / 2 - rr + rr * Math.sin(a)]); }
      rim.push([W2, yr, -D / 2 + r2]);
      bead(rim, rR, mR);
    }
    if (pouch) {
      // the zip: a tape along each top edge, a row of teeth on each, and a slider with its pull hanging over the
      // front. Opening it runs the slider to the other end, then parts the top edges like a mouth.
      // It follows the top edge, straight or rounded, zw long about the middle.
      const edge = pathWalk(dome ? [...topPath(g.front)].reverse() : [[-W2, H], [W2, H]]), on = (s) => edge.at(edge.len / 2 + s);
      const zw = edge.len - 1.2, A = Math.min(g.Wt * 0.17, 4.2), half = D / 2, N = dome ? 90 : 40, xs = zw / 2 - 1.4;
      const mouth = (x, y) => { const u = Math.max(0, 1 - ((2 * x) / g.Wt) ** 2), v = Math.max(0, (y - 0.3 * H) / (0.7 * H)); return A * Math.pow(u, 0.75) * v * v; };
      mouthOf = mouth;
      const panels = [[frontG, 1], [backG, -1]].map(([gm, s]) => ({ gm, s, p0: Float32Array.from(gm.attributes.position.array) }));
      const teeth = keep('zip|teeth|' + st.hwFinish, () => {
        const c = document.createElement('canvas'), x = c.getContext('2d');
        c.width = 8; c.height = 2;
        x.fillStyle = '#000'; x.fillRect(0, 0, 8, 2);
        x.fillStyle = '#fff'; x.fillRect(0, 0, 5, 2);
        const bump = new THREE.CanvasTexture(c);
        bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
        bump.repeat.set(3.2, 1);
        return new THREE.MeshStandardMaterial({ color: lin(HW[st.hwFinish] || HW.gold), metalness: 1, roughness: 0.3, envMapIntensity: 1.35, bumpMap: bump, bumpScale: 0.05, side: THREE.DoubleSide });
      });
      // a strip along the zip between two rows of points, given by rows(x, a) for openness a, x being how far
      // along the zip from its middle
      const strips = [];
      const strip = (m, rows) => {
        const gm = new THREE.BufferGeometry(), uv = [], idx = [];
        for (let i = 0; i <= N; i++) { const x = -zw / 2 + (zw * i) / N; uv.push(x, 0, x, 1); if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2); }
        gm.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((N + 1) * 6), 3));
        gm.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        gm.setIndex(idx);
        add(gm, m, false);
        strips.push({ gm, rows });
      };
      for (const s of [1, -1]) {
        strip(zipTape(), (l, a) => { const { x, y, nx, ny } = on(l), o = half + a * mouth(x, y), u = 0.02, v = 0.07 - 0.1 * a; return [x + nx * u, y + ny * u, s * o, x + nx * v, y + ny * v, s * (o - half + 0.05)]; });
        strip(teeth, (l, a) => { const p = on(l), o = a * mouth(p.x, p.y), u = 0.13 - 0.1 * a, x = p.x + p.nx * u, y = p.y + p.ny * u; return [x, y, s * (o + 0.2), x, y, s * (o - 0.02)]; });
      }
      // the slider turns with the zip, and its pull always hangs straight down
      const sl = new THREE.Group(), hang = new THREE.Group();
      group.add(sl, hang);
      add(new RoundedBoxGeometry(1.1, 0.42, 0.75, 2, 0.14), metal, true, sl).position.set(0, 0.3, 0);
      const pull = add(new RoundedBoxGeometry(0.6, 2.2, 0.14, 2, 0.06), metal, true, hang);
      pull.position.set(0, -0.7, half + 0.32);
      pull.rotation.x = -0.18;
      poses.push((v) => {
        const a = ease((v - 0.3) / 0.7);
        const { x, y, nx, ny } = on(xs - ease(v / 0.5) * (2 * xs - 0.3));
        sl.position.set(x, y, 0);
        sl.rotation.z = Math.atan2(-nx, ny);
        hang.position.set(x, y, 0);
        for (const { gm, s, p0 } of panels) {
          const p = gm.attributes.position, arr = p.array;
          for (let i = 0; i < p.count; i++) arr[i * 3 + 2] = p0[i * 3 + 2] + s * a * mouth(p0[i * 3], p0[i * 3 + 1]);
          p.needsUpdate = true;
          gm.computeVertexNormals();
          gm.computeBoundingBox();
          gm.computeBoundingSphere();
        }
        for (const { gm, rows } of strips) {
          const p = gm.attributes.position;
          for (let i = 0; i <= N; i++) p.array.set(rows(-zw / 2 + (zw * i) / N, a), i * 6);
          p.needsUpdate = true;
          gm.computeVertexNormals();
          gm.computeBoundingBox();
          gm.computeBoundingSphere();
        }
      });
    }
  }

  /* ---------- inside: the maker's label, and the pocket, on the back wall ---------- */
  if (!pouch) {
    // a point on the inside of the back, l cm in from it, at x across and y up; and the way the wall faces there
    const wallAt = bucket
      ? (x, y, l) => { const r0 = rAt(y), a = x / r0, r = r0 + wallW(Math.PI * r0 - x, y) - l; return [Math.sin(a) * r, y, -Math.cos(a) * r]; }
      : (x, y, l) => [x, y, backZ(x, y) + l];
    const wallN = bucket ? (x, y) => { const a = x / rAt(y); return [-Math.sin(a), 0, Math.cos(a)]; } : () => [0, 0, 1];
    const box4 = (cy, w, h, r) => roundPoly([[-w / 2, cy + h / 2], [-w / 2, cy - h / 2], [w / 2, cy - h / 2], [w / 2, cy + h / 2]], r);
    const sewn = (pts2, lOf, closed = false) => { const d = densify(pts2, 0.4, closed); lines.push({ pts: d.map(([x, y]) => wallAt(x, y, lOf(x, y) + OFF)), ns: d.map(([x, y]) => wallN(x, y)), closed }); };
    // the label: a strip of leather foil-stamped HOOK & CHAIN, stitched under the top edge
    const lw = Math.min(5, g.Wt * 0.32), lh = lw * 0.34, ly = (domeLid ? spring : H) - Math.max(1.5, 0.07 * H);
    const lab = [backPart, 'body', 'strap'].map((p) => leatherOf(st, p)).find((L) => !isCrochet(L.t)) || { t: 'vegtan', c: '#d9b48a' };
    const patch = (geom, m) => { add(geom, m, false); dim(geom, true); };
    patch(patchGeometry(box4(ly, lw, lh, [0.2, 0.2, 0.2, 0.2]), (x, y) => wallAt(x, y, 0.09), 6, 2), keep(`leather|${lab.t}|${lab.c}|1`, () => leatherMaterial(lab.t, lab.c)));
    const tw = lw * 0.8, word = new THREE.PlaneGeometry(tw, tw / 6, 8, 1), wp = word.attributes.position;
    for (let i = 0; i < wp.count; i++) wp.setXYZ(i, ...wallAt(wp.getX(i), ly + wp.getY(i), 0.105));
    word.computeVertexNormals();
    add(word, keep('logo|label', () => new THREE.MeshStandardMaterial({ color: lin('#e3c063'), metalness: 0.85, roughness: 0.3, envMapIntensity: 1.35, emissive: new THREE.Color(0x3a2a06), alphaMap: new THREE.CanvasTexture(logoCanvas('word').c), transparent: true, alphaTest: 0.3 })), false);
    sewn(box4(ly, lw - 0.36, lh - 0.36, [0.1, 0.1, 0.1, 0.1]), () => 0.09, true);
    // the pocket, the size the pattern cuts it, under the label
    const pw = Math.round(Math.min(bucket ? Math.PI * g.Wt * 0.3 : g.Wt * 0.65, 20) * 2) / 2, y1 = ly - lh / 2 - 0.9, ph = Math.min(Math.round(Math.min(H * 0.55, 15) * 2) / 2, y1 - 1.2);
    if (st.pocket === 'slip' && ph > 2) {
      const pk = roundPoly([[-pw / 2, y1], [-pw / 2, y1 - ph], [pw / 2, y1 - ph], [pw / 2, y1]], [0, 0.6, 0.6, 0]);
      // it stands a little off the wall, most at the middle of its open top
      const gape = (x, y) => 0.14 + 0.4 * swell((x + pw / 2) / pw) * Math.max(0, (y - (y1 - ph)) / ph);
      const m = st.lining === 'none' ? leather('body') : lining(backPart, THREE.FrontSide);
      patch(patchGeometry(pk, (x, y) => wallAt(x, y, gape(x, y)), 16, 8), m);
      bead(densify([[-pw / 2, y1], [pw / 2, y1]], 0.5).map(([x, y]) => wallAt(x, y, gape(x, y))), 0.07, m);
      sewn(roundPoly([[-pw / 2 + 0.35, y1], [-pw / 2 + 0.35, y1 - ph + 0.35], [pw / 2 - 0.35, y1 - ph + 0.35], [pw / 2 - 0.35, y1]], [0, 0.4, 0.4, 0]), gape);
    } else if (st.pocket === 'zip' && ph > 2) {
      const yz = y1 - 0.9;
      patch(patchGeometry(box4(yz, pw, 1.5, [0.3, 0.3, 0.3, 0.3]), (x, y) => wallAt(x, y, 0.07), 12, 2), zipTape());
      add(patchGeometry(box4(yz, pw - 1, 0.3, [0.1, 0.1, 0.1, 0.1]), (x, y) => wallAt(x, y, 0.1), 12, 1), metal, false);
      const tab = add(new RoundedBoxGeometry(0.5, 1.3, 0.1, 2, 0.04), metal, false);
      tab.position.fromArray(wallAt(-pw / 2 + 0.9, yz - 0.6, 0.2));
      if (bucket) tab.rotation.y = -(-pw / 2 + 0.9) / rAt(yz);
      sewn(box4(yz, pw - 0.3, 1.2, [0.2, 0.2, 0.2, 0.2]), () => 0.07, true);
    }
  }

  /* ---------- straps and handles ---------- */
  let strapTop = null;
  const sw = g.S, chain = hasChain(st), cStrap = isC('strap'), bandT = cStrap ? tk('strap') : Math.max(0.2, 2 * tk('strap'));
  // the curve mk(h) whose length is len, found by trying heights h
  const fitLen = (mk, len) => {
    let lo = 0.5, hi = 300;
    for (let i = 0; i < 28; i++) { const m = (lo + hi) / 2; if (mk(m).getLength() < len) lo = m; else hi = m; }
    return mk((lo + hi) / 2);
  };
  const curve = (pts, z = 0) => new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, z)));
  // an arch standing on (-a, y0) and (a, y0), h high: half an ellipse, the shape a firm handle takes
  const arch = (a, y0, h, n = 16) => Array.from({ length: n + 1 }, (_, i) => { const f = (Math.PI * i) / n; return [-a * Math.cos(f), y0 + h * Math.sin(f)]; });
  const smooth = (pts, z = 0) => new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, z)), false, 'centripetal');
  // a flat strap through pts (each [x, y, z]), its face looking along ups, stitched down both edges on both faces
  // (crochet is not stitched). ends: whether its first and its last end are cut off, as an end sewn down on the bag
  // is, rather than running on into a ring or the next length of the strap.
  const band = (pts, ups, width, part, stitched = true, parent = group, ends = [false, false]) => {
    const strap = bandGeometry(pts, ups, width, bandT);
    if (burn(part)) bandWear(strap, pts.length, { ends });
    add(strap, leather(part), true, parent);
    const es = Math.min(e, width * 0.3), fr = bandFrames(pts, ups);
    if (stitched && !cStrap && width - 2 * es > 0.3) for (const s of [1, -1]) for (const k of [1, -1]) {
      linesOf(parent).push({
        pts: pts.map((p, i) => { const { a, n } = fr[i]; return [0, 1, 2].map((d) => p[d] + a[d] * k * (width / 2 - es) + n[d] * s * (bandT / 2 + OFF)); }),
        ns: fr.map(({ n }) => n.map((v) => v * s)),
      });
    }
  };
  const along = (c, step = 0.6) => c.getSpacedPoints(Math.max(24, Math.round(c.getLength() / step))).map((v) => [v.x, v.y, v.z]);
  const chainAlong = (pts, parent = group) => {
    const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), len = c.getLength(), n = Math.max(1, Math.floor(len / 1.5));
    const tor = new THREE.TorusGeometry(0.62, 0.15, 8, 20);
    tor.scale(1.35, 1, 1);
    const im = new THREE.InstancedMesh(tor, metal, n), m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), q2 = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), one = new THREE.Vector3(1, 1, 1), box = new THREE.Box3();
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, p = c.getPointAt(u), tg = c.getTangentAt(u);
      qq.setFromUnitVectors(X, tg);
      q2.setFromAxisAngle(tg, i % 2 ? Math.PI / 2 : 0);
      qq.premultiply(q2);
      im.setMatrixAt(i, m4.compose(p, qq, one));
      box.expandByPoint(p);
    }
    box.expandByScalar(1);
    im.geometry.boundingBox = box;
    im.geometry.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    im.castShadow = true;
    parent.add(im);
    // a woven chain has a leather lace through it
    if (st.chain === 'woven') add(cmUV(new THREE.TubeGeometry(c, Math.max(60, Math.round(len * 2)), 0.28, 8, false), len, 1.76), leather('strap'), true, parent);
  };

  if (g.s === 'tote' || g.s === 'box') {
    // two flat handles, one on the front and one on the back. Each end lies on the panel, where it is stitched
    // down; the arch between them stands on the top edge, and falls outwards when the bag is opened.
    // They lie on the panel's surface; on crochet, on top of its stitches (and clear of its thick top edge).
    const a = g.Wt * 0.22, Ht = topY(a), off = bandT / 2 + 0.03 + (isC('body') ? 0.45 * tk('body') : 0), zr = D / 2 + off;
    for (const zs of [1, -1]) {
      const zOf = zs > 0 ? frontZ : backZ, c = fitLen((h) => smooth([[-a, Ht - 4], ...arch(a, Ht, h), [a, Ht - 4]]), g.L), all = along(c);
      const lay = (pts) => pts.map(([x, y]) => [x, y, (y < Ht ? zOf(x, y) : zOf(a, Ht)) + zs * off]), ups = (pts) => pts.map(() => [0, 0, zs]);
      // where the curve crosses the top edge, on its way up and on its way down
      const i0 = all.findIndex((p) => p[1] > Ht + 0.05), i1 = all.length - 1 - [...all].reverse().findIndex((p) => p[1] > Ht + 0.05);
      const below = (pts) => pts.filter((p) => p[1] < Ht - 0.05);
      const [hp, hi] = hinge(group, Ht, zs * zr, [[-a, Ht, zs * zr], [a, Ht, zs * zr]]);
      for (const x of [-a, a]) room(zs > 0 ? 'front' : 'back', boxRoom(x - sw / 2, x + sw / 2, Ht - 4, Ht + 1));
      // (each tail runs from its end sewn down on the panel up to the top edge, or from the top edge down to its end)
      for (const [tail, ends] of [[[...below(all.slice(0, i0)), [-a, Ht]], [true, false]], [[[a, Ht], ...below(all.slice(i1 + 1))], [false, true]]]) {
        const pts = lay(tail);
        if (chain) chainAlong(pts);
        else band(pts, ups(pts), sw, 'strap', true, group, ends);
      }
      const top = lay([[-a, Ht], ...all.slice(i0, i1 + 1), [a, Ht]]);
      if (chain) chainAlong(top, hi);
      else band(top, ups(top), sw, 'strap', true, hi);
      poses.push((v) => { hp.rotation.x = zs * 2.85 * ease(v); });
      if (zs > 0) { const peak = c.getPoint(0.5); strapTop = new THREE.Vector3(peak.x, peak.y, zr); }
      // branded rivets at the handle ends
      if (st.engrave) for (const x of [-a, a]) {
        const r = add(new THREE.SphereGeometry(0.42, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), metal);
        r.scale.set(1, 0.4, 1);
        r.rotation.x = (zs * Math.PI) / 2;
        r.position.set(x, Ht - 3, zOf(x, Ht - 3) + zs * (chain ? 0.02 : off + bandT / 2 + 0.01));
      }
    }
  } else if (g.s === 'crossbody' || bucket) {
    // a flat strap between two D-rings, each held by a tab stitched to the side
    // (on a rounded top, at the head of the gusset, where the curve springs)
    const Hs = dome ? spring : H, outside = (y) => (bucket ? rAt(Math.min(y, H)) : spanAt(poly, Math.min(y, Hs))[1]);
    const yb = Hs + 0.5, hw = sw / 2 + 0.12, xr = outside(Hs) + bandT + 0.22;
    for (const sx of [1, -1]) {
      const tab = densify([[Hs - 3, 0], [yb + 0.15, 0]], 0.4).map(([y]) => [sx * (outside(y) + bandT / 2 + 0.1), y, 0]);
      const tw = Math.min(sw * 0.9, D > 2 ? D - 0.6 : sw);
      band(tab, tab.map(() => [sx, 0, 0]), tw, 'strap', false, group, [true, false]); // its foot is sewn down; its head turns over the ring
      room(bucket ? 'wall' : 'gusset', boxRoom(sx > 0 ? 0 : -Infinity, sx > 0 ? Infinity : 0, Hs - 3, Hs + 2, -tw / 2, tw / 2));
      // the D-ring: its curve rises from the bar's back end over to its front end, and the bar closes it
      const ring = Array.from({ length: 25 }, (_, i) => { const f = Math.PI - (Math.PI * i) / 24; return [sx * xr, yb + hw * Math.sin(f), hw * Math.cos(f)]; });
      add(beadGeometry(ring, 0.13, true, 12, 8), metal);
    }
    const y0 = yb + hw, x = xr;
    const c = fitLen((h) => curve([[-x, y0], [-x, y0 + 1], [-x * 0.9, y0 + h * 0.55], [-x * 0.4, y0 + h * 0.93], [0, y0 + h], [x * 0.4, y0 + h * 0.93], [x * 0.9, y0 + h * 0.55], [x, y0 + 1], [x, y0]]), g.L);
    const pts = along(c), n = pts.length, before = group.children.length;
    if (chain) chainAlong(pts);
    else band(pts, pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l, 0]; }), sw, 'strap');
    // the long strap may rise out of the picture: the view is framed on the bag
    for (const o of group.children.slice(before)) o.userData.strap = true;
    strapTop = c.getPoint(0.5);
  } else if (g.s === 'tophandle' || g.s === 'twohandle') {
    // rolled handles on the lid: each end is wrapped round a ring, and each ring is held by a leather loop
    const two = g.s === 'twohandle', tr = Math.max(0.45, sw * (two ? 0.42 : 0.45)), a = g.Wt * (two ? 0.21 : 0.2);
    const rr = tr + 0.4, yL = yTop - H + topY(a), tilt = domeLid ? Math.atan2(topY(a - 0.5) - topY(a + 0.5), 1) : 0;
    const depth = two ? 1.5 : Math.min(2.2, D * 0.5);
    for (const z of two ? [D / 2 - 1.2, -D / 2 + 1.2] : [0]) {
      // On a lid that bends, a handle rides whole on the leather under its loops, which stays flat there; and it
      // stands as low as the lid has settled under it.
      const on = sheet ? sheet.rider(yTop, z) : lid, down = sheet ? (lidAt(-a, z) + lidAt(a, z)) / 2 : 0, yR = yL + down + 0.22 + rr, y0 = yR + rr - 0.12;
      if (sheet) sheet.stiffen(P.locate(yTop, z - depth / 2)[0] - 0.1, P.locate(yTop, z + depth / 2)[0] + 0.1);
      const c = fitLen((h) => smooth(arch(a, y0, h), z), g.L);
      add(cmUV(new THREE.TubeGeometry(c, 120, tr, 14, false), c.getLength(), 2 * Math.PI * tr), leather('strap'), true, on);
      if (z >= 0) strapTop = c.getPoint(0.5);
      // a rolled handle is closed by a seam along its underside: one row of stitches each side of it
      if (!cStrap) {
        const n = Math.max(24, Math.round(c.getLength() / 0.5)), ps = c.getSpacedPoints(n), ts = ps.map((_, i) => c.getTangentAt(i / n));
        for (const k of [1, -1]) {
          const ns = ps.map((pt, i) => {
            // towards the middle of the arch, turned a little to the front or the back
            let nx = -ts[i].y, ny = ts[i].x;
            if (nx * -pt.x + ny * (y0 - pt.y) < 0) { nx = -nx; ny = -ny; }
            return [nx * 0.82, ny * 0.82, k * 0.57];
          });
          linesOf(on).push({ pts: ps.map((pt, i) => [pt.x + ns[i][0] * (tr + OFF), pt.y + ns[i][1] * (tr + OFF), z + ns[i][2] * (tr + OFF)]), ns });
        }
      }
      for (const x of [-a, a]) {
        add(cmUV(new THREE.SphereGeometry(tr * 1.04, 16, 10), 2 * Math.PI * tr, Math.PI * tr), leather('strap'), true, on).position.set(x, y0, z);
        add(new THREE.TorusGeometry(rr, 0.13, 14, 48), metal, true, on).position.set(x, yR, z);
        const loop = cmUV(new RoundedBoxGeometry(tr * 2.1, 0.5, depth, 2, 0.14), tr * 2.1, depth), yLoop = yL + (sheet ? lidAt(x, z) : 0);
        loop.translate(0, 0.27, 0);
        loop.rotateZ(x < 0 ? tilt : -tilt); // flat on the lid, rounded or not
        loop.translate(x, yLoop, z);
        add(loop, leather('strap'), true, on);
        // the loop stands in a patch of shade on the lid
        const under = contact(tr * 2.1, depth, 0.55, on);
        under.rotateX(-Math.PI / 2);
        under.rotateZ(x < 0 ? tilt : -tilt);
        under.translate(x, yLoop + 0.03, z);
        room('lid', boxRoom(x - rr - 0.15, x + rr + 0.15, -Infinity, Infinity, z - depth / 2, z + depth / 2));
      }
    }
  }

  /* ---------- the logo ---------- */
  if (st.logo !== 'none') {
    // on a flap that bends, a stamped or foiled logo bends with the leather, and a plate rides on it whole
    const pl = logoPlace(st, g), flip = pl.pos === 'back' ? -1 : 1, fin = st.finish, bends = sheet && pl.pos === 'flap';
    const lp = bends ? sheet.group : flap && pl.pos === 'flap' ? flapG : domeLid && pl.pos === 'back' && pl.y > g.back.spring ? lid : group;
    const on = flap && (pl.pos === 'flap' || pl.pos === 'back') ? 'flap' : 'body', col = leatherOf(st, on).c;
    // a point on the bag's surface, lifted l off it: (x, y) on a panel, or round the bucket's wall
    const place = bucket
      ? (u, y, l) => { const r0 = rAt(y), a = u / r0, r = r0 + wallOut(u, y) + l; return [Math.sin(a) * r, y, Math.cos(a) * r]; }
      : pl.pos === 'flap' ? (x, y, l) => [x, y, flapZ(x, y) + l] : pl.pos === 'back' ? (x, y, l) => [x, y, backZ(x, y) - l] : (x, y, l) => [x, y, frontZ(x, y) + l];
    // bobbles keep clear of it (on crochet it is always a plate)
    {
      const pw = pl.w * 1.25 + 0.4, ph = pl.h * 1.25 + 1, where = bucket ? 'wall' : pl.pos === 'flap' ? 'flap' : pl.pos === 'back' ? 'back' : 'front';
      if (bucket) { const c = place(pl.x, pl.y, 0), r = Math.hypot(pw, ph) / 2 + reach; room(where, (p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) < r); }
      else room(where, boxRoom(pl.x - pw / 2, pl.x + pw / 2, pl.y - ph / 2, pl.y + ph / 2));
    }
    // the logo as a decal bent to the surface (mirrored on the back, so it reads the right way round from behind)
    const decal = (m, l = 0.03) => {
      const geom = new THREE.PlaneGeometry(pl.w, pl.h, 12, 12), p = geom.attributes.position;
      for (let i = 0; i < p.count; i++) p.setXYZ(i, ...place(pl.x + flip * p.getX(i), pl.y + p.getY(i), l));
      geom.computeVertexNormals();
      add(geom, m, false, lp);
    };
    const art = (k, make) => keep(`logo|${st.logo}|${k}`, () => { const m = make(); m.alphaMap = new THREE.CanvasTexture(logoCanvas(st.logo).c); return m; });
    // crochet takes neither a stamp nor foil: on it the logo is always a plate, held by its prongs
    if (fin === 'plate' || isC(on)) {
      const pw = pl.w * 1.25, ph = pl.h * 1.25 + (pl.h < pl.w / 2 ? 0.8 : 0.6), [X, Y, Z] = place(pl.x, pl.y, 0.16), to = bends ? sheet.rider(Y, Z, X) : lp;
      if (bends) sheet.stiffen(runAt(pl.y + ph / 2 + 0.1), runAt(pl.y - ph / 2 - 0.1), Math.abs(pl.x) + pw / 2 + 0.2);
      const plate = add(new RoundedBoxGeometry(pw, ph, 0.28, 2, 0.1), metal, true, to);
      plate.position.set(X, Y, Z);
      if (bucket) plate.rotation.y = pl.x / rAt(pl.y);
      const text = new THREE.Mesh(new THREE.PlaneGeometry(pl.w, pl.h), art('plate', () => new THREE.MeshStandardMaterial({ color: 0x4a3410, transparent: true, alphaTest: 0.3, roughness: 0.6 })));
      text.position.set(X, Y, Z + flip * 0.145);
      if (flip < 0) text.rotation.y = Math.PI;
      to.add(text);
    } else if (fin === 'foil') decal(art('foil', () => new THREE.MeshStandardMaterial({ color: lin('#e3c063'), metalness: 0.85, roughness: 0.3, envMapIntensity: 1.35, emissive: new THREE.Color(0x3a2a06), transparent: true, alphaTest: 0.3 })));
    else decal(keep(`logo|${st.logo}|deboss|${col}`, () => {
      const am = new THREE.CanvasTexture(logoCanvas(st.logo).c);
      return new THREE.MeshStandardMaterial({ color: lin(shade(col, -0.45)), roughness: 0.7, alphaMap: am, bumpMap: am, bumpScale: -0.3, transparent: true, opacity: 0.8, alphaTest: 0.3 });
    }), 0.02);
  }
  // the brand, engraved on hardware: the chosen logo, or the interlocked HC when there is none
  const engraved = (w, h, x, y, z, parent = group) => {
    const brand = st.logo === 'none' ? 'mono' : st.logo, { c, asp } = logoCanvas(brand), ww = asp > 2 ? w : Math.min(w, h);
    const m = keep(`logo|engrave|${brand}`, () => new THREE.MeshStandardMaterial({ color: 0x1d1406, alphaMap: new THREE.CanvasTexture(c), transparent: true, alphaTest: 0.3, roughness: 0.7 }));
    const me = new THREE.Mesh(new THREE.PlaneGeometry(ww, ww / asp), m);
    me.position.set(x, y, z);
    parent.add(me);
  };

  /* ---------- charm, clasp ---------- */
  if (st.charm !== 'none') {
    // hung near the top left of the front; on a flap it goes up with the flap and keeps hanging straight down
    const cx = -W2 + 1.2 + 0.3 * g.topR, y = topY(cx) - 0.5, zc = bucket ? 0 : (flap ? flapZ(cx, y) : frontZ(cx, y)) + 0.55;
    const grp = sheet ? sheet.rider(y, zc, cx, { hang: true }) : new THREE.Group();
    if (bucket) { const a = -0.5, r = R2 + 0.6; grp.position.set(Math.sin(a) * r, y, Math.cos(a) * r); grp.rotation.y = a; }
    else grp.position.set(cx, y, zc);
    if (!sheet) flapG.add(grp);
    // it hangs some 8 cm down the piece it is on, and bobbles keep out from under it
    if (bucket) { const gx = grp.position.x, gz = grp.position.z; room('wall', (p) => Math.hypot(p[0] - gx, p[2] - gz) < 1.8 + reach && p[1] > y - 7.6 - reach); }
    else for (const where of flap ? ['flap', 'front'] : ['front']) room(where, boxRoom(cx - 1.7, cx + 1.7, y - 7.6, y + 1));
    if (lidP) poses.push(() => { grp.rotation.x = -lidP.rotation.x; });
    const ring = add(new THREE.TorusGeometry(0.7, 0.12, 12, 40), metal, true, grp);
    ring.rotation.y = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.07, 0.07, 1.6, 8), metal, true, grp).position.y = -1.4;
    if (st.charm === 'disc') {
      const d = add(new THREE.CylinderGeometry(1.6, 1.6, 0.22, 48), metal, true, grp);
      d.rotation.x = Math.PI / 2;
      d.position.y = -3.6;
      engraved(2.4, 2.4, 0, -3.6, 0.115, grp);
    } else {
      // a hang tag is always leather: the body's, or the first leather part's when the body is crochet
      const L = ['body', 'flap', 'strap', 'sides'].map((p) => leatherOf(st, p)).find((l) => !isCrochet(l.t)) || { t: 'vegtan', c: '#d9b48a' };
      const sh = new THREE.Shape(roundPoly([[-1.6, 0], [1.6, 0], [1.6, -5], [-1.6, -5]], [0, 0, 0.8, 0.8]).map((p) => new THREE.Vector2(p[0], p[1])));
      const tg = add(new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 }), keep(`leather|${L.t}|${L.c}|1`, () => leatherMaterial(L.t, L.c)), true, grp);
      tg.position.set(0, -2.1, -0.1);
      const { c } = logoCanvas(st.logo === 'none' ? 'mono' : st.logo);
      const dm = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), keep(`logo|tag|${st.logo}|${L.c}`, () => new THREE.MeshStandardMaterial({ color: lin(shade(L.c, -0.5)), alphaMap: new THREE.CanvasTexture(c), transparent: true, alphaTest: 0.3 })));
      dm.position.set(0, -4.4, 0.1);
      grp.add(dm);
      add(new THREE.TorusGeometry(0.35, 0.1, 12, 40), metal, true, grp).position.set(0, -2.6, 0.1);
    }
  }
  if (flap && st.clasp !== 'none') {
    const yb = yF - g.F;
    if (st.clasp === 'turnlock') {
      // a twist-lock: a slotted plate on the flap, backed by a second plate inside it; on the front, under it,
      // a base with a post and a turn piece. The turn piece passes through the slot and is turned across it to lock.
      const yL = yb + Math.min(3.1, Math.max(2.2, g.F * 0.3)), ys = yL + 0.32;
      // the plate: how far its face stands off the flap, and the chamfer round the face, so wide and so high
      const face = 0.2, cut = 0.11, rise = 0.07;
      room('flap', boxRoom(-1.75, 1.75, yL - 1.35, yL + 1.35));
      // a flat plate w × h about (0, y) lies on the highest point of the surface under it (far = -1: the lowest)
      const rest = (zOf, w, h, y, far = 1) => far * Math.max(...[[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1]].map(([i, j]) => far * zOf((i * w) / 2, y + (j * h) / 2)));
      const zf = rest(flapZ, 3.5, 2.7, yL) + 0.02, zi = rest(flapZ, 2.9, 1.9, yL + 0.2, -1) - 0.02;
      // on a flap that bends, the plate and what is fixed to it ride whole on the leather, which stays flat under them
      const on = sheet ? sheet.rider(yL, zf) : flapG;
      if (sheet) sheet.stiffen(runAt(yL + 1.5), runAt(yL - 1.5), 2);
      const rect = (w, h, r, dy = 0) => roundPoly([[-w / 2, h / 2 + dy], [-w / 2, -h / 2 + dy], [w / 2, -h / 2 + dy], [w / 2, h / 2 + dy]], [r, r, r, r]).map(([x, y]) => new THREE.Vector2(x, y));
      // the plate is 3.6 by 2.8 at its widest, and its slot at its narrowest lets the turn piece just through: the
      // chamfer cuts the face that much smaller than the one, and its opening that much wider than the other
      const sh = new THREE.Shape(rect(3.6 - 2 * cut, 2.8 - 2 * cut, 0.6 - cut)), slotPts = rect(1.85 + 2 * cut, 0.72 + 2 * cut, 0.33 + cut, 0.32);
      sh.holes.push(new THREE.Path([...slotPts].reverse()));
      // cut metal: crisp where the chamfer meets the face and the wall, round where it turns the plate's corners,
      // and the face lit as a low dome, as polished plate is never dead flat
      const plate = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelThickness: rise, bevelSize: cut, bevelSegments: 1 });
      add(pillowed(creased(plate, 25), 0.14), metal, true, on).position.set(0, yL, zf + face - 0.1 - rise);
      contact(3.5, 2.7, 0.5, on).translate(0.06, yL - 0.1, zf - 0.004); // the plate's shade on the flap, a little down and away from the lamp
      if (st.engrave) engraved(2.5, 0.62, 0, yL - 0.78, zf + face + 0.01, on);
      // the slot goes through the flap: dark where the plate is cut away, outside and in
      const hole = keep('hole', () => new THREE.MeshBasicMaterial({ color: 0x0d0907, side: THREE.DoubleSide }));
      add(new THREE.ShapeGeometry(new THREE.Shape(slotPts)), hole, false, on).position.set(0, yL, zf + 0.006);
      add(new RoundedBoxGeometry(2.9, 1.9, 0.07, 2, 0.03), metal, false, on).position.set(0, yL + 0.2, zi - 0.035);
      add(new THREE.ShapeGeometry(new THREE.Shape(slotPts)), hole, false, on).position.set(0, yL, zi - 0.075);
      const zb = rest(frontZ, 2.6, 1.7, ys), zt = zf + face + 0.28;
      add(new RoundedBoxGeometry(2.6, 1.7, 0.14, 2, 0.06), metal).position.set(0, ys, zb + 0.07);
      const post = add(new THREE.CylinderGeometry(0.3, 0.3, zt - zb, 16), metal);
      post.rotation.x = Math.PI / 2;
      post.position.set(0, ys, (zb + zt) / 2);
      const turn = add(new RoundedBoxGeometry(0.64, 1.85, 0.46, 3, 0.2), metal);
      turn.position.set(0, ys, zt);
      poses.unshift((v) => { turn.rotation.z = (Math.PI / 2) * ease(v / 0.14); });
    } else {
      // a magnetic snap: its two halves meet under the flap, and a small cap shows on the outside
      const ys = yb + 1.5, zf = flapZ(0, ys), zb = frontZ(0, ys);
      room('flap', boxRoom(-0.62, 0.62, ys - 0.62, ys + 0.62));
      const disc = (r, h, z, parent) => { const d = add(new THREE.CylinderGeometry(r, r, h, 32), metal, true, parent); d.rotation.x = Math.PI / 2; d.position.set(0, ys, z); };
      const on = sheet ? sheet.rider(ys, zf) : flapG;
      if (sheet) sheet.stiffen(runAt(ys + 0.9), runAt(ys - 0.9), 0.9);
      const cap = add(new THREE.SphereGeometry(0.62, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), metal, true, on);
      cap.scale.set(1, 0.45, 1);
      cap.rotation.x = Math.PI / 2;
      cap.position.set(0, ys, zf + 0.01);
      disc(0.85, 0.1, zb + 0.05, group);
      disc(0.4, 0.2, zb + 0.1, group);
      disc(0.85, 0.08, zf - 0.05, on);
    }
  }

  /* ---------- the bobbles of bobble stitch ---------- */
  for (const { geom, part, parent, place, around } of bobbled) {
    const col = leatherOf(st, part).c, placeAt = typeof place === 'function' ? place : () => place;
    // none under the bag, where it stands, nor where something lies on the fabric (nor where a piece has no place for one)
    const sites = bobbleSites(geom, { around, avoid: (p, n) => { if (n[1] < -0.5) return true; const where = placeAt(p); return where === null || (taken[where] || []).some((f) => f(p)); } });
    const pair = bobbleMeshes(sites, keep('bobble|' + col, () => bobbleMaterial(col)), keep('bobble|shadow', bobbleShadowMaterial));
    if (!pair) continue;
    pair[1].userData.nofit = true;
    parent.add(...pair);
    // a pouch's bobbles move, and lean, with its sides as the zip opens
    if (mouthOf) {
      const sd = place === 'front' ? 1 : -1, e = 0.05, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
      // how far the side moves out at each bobble, and how that changes along x and up y
      const bend = sites.map(({ p: [x, y] }) => [mouthOf(x, y), (mouthOf(x + e, y) - mouthOf(x - e, y)) / (2 * e), (mouthOf(x, y + e) - mouthOf(x, y - e)) / (2 * e)]);
      poses.push((v) => {
        const a = sd * ease((v - 0.3) / 0.7);
        placeBobbles(pair, sites.map(({ p, n, t }, i) => {
          const [m, gx, gy] = bend[i], b = cross(n, t), lean = (q) => [q[0], q[1], q[2] + a * (gx * q[0] + gy * q[1])], t2 = unit(lean(t));
          return { p: [p[0], p[1], p[2] + a * m], n: unit(cross(t2, lean(b))), t: t2 };
        }));
      });
    }
  }

  /* ---------- stitches, and the shadow under the bag ---------- */
  const threadCol = ['#d9b48a', '#e6ded0', '#faf9f6', '#d8c7b5'].includes(st.lcol) ? '#7a4e26' : '#ece3d2';
  const thread = keep('thread|' + threadCol, () => new THREE.MeshStandardMaterial({ color: lin(threadCol), roughness: 0.55 }));
  for (const [parent, ls] of lineSets) {
    const sites = stitchSites(ls, st.pitch / 10);
    if (!sites.length) continue;
    const im = stitches(sites, st.pitch / 10, thread);
    // the stitches lie on the other parts, so they are left out of the view's framing (they run up the strap too)
    im.userData.onParts = true;
    parent.add(im, stitchSeats(sites, st.pitch / 10, OFF));
  }
  const m = 3.4, fw = g.W, fd = bucket ? g.W : pouch ? D + 0.3 : D;
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(fw + 2 * m, fd + 2 * m), contactMaterial(fw, fd, bucket, m));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = SHADOW_Y;
  shadow.renderOrder = -1;
  shadow.userData.nofit = true;
  group.add(shadow);

  if (sheet) sheet.settle();
  // the bag is built: now it settles
  if (settled) {
    slump(group, settled);
    if (strapTop) strapTop.fromArray(settled.at(strapTop.x, strapTop.y, strapTop.z));
  }
  const pose = (v) => { for (const f of poses) f(v); };
  pose(0);
  withUv2(group);
  withWear(group);
  freeUnused();
  // slouch: the move a soft bag has made in settling ({ at(x, y, z) → where that point of the bag as cut now is }), or null
  return { strapTop, pose, opens: flap ? 'flap' : pouch ? 'zip' : bucket ? 'top' : 'handles', slouch: settled };
}
