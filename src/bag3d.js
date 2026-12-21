// The bag in 3D, rebuilt from the design on every change (and on every frame of a drag).
//
// What makes it look like leather rather than card: panels bow out a little between their seams, more in soft
// leathers; seams and cut edges are rounded, painted beads; the flap is draped over the bowed front from a
// rounded fold at the top; open bags show their lining (or the flesh side) inside; straps are flat bands with
// stitched edges, on D-rings, and top handles are rolled; stitches are plump, slanted thread; and the bag sits
// in its own soft contact shadow. Every surface has its leather's grain, shine and clear coat, from the same
// material as the leather samples.
//
// Lengths are in cm: x across the bag, y up, z out of the front; the base sits on y = 0.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { LT, hasFlap, leatherOf } from './data.js';
import { roundPoly, subPath } from './geometry.js';
import { geo, frontBase, flapOutline, flapStitch, frontStitch, logoPlace, hasChain } from './pattern.js';
import { leatherMaterial, disposeMaterial, withUv2 } from './leather-material.js';
import { panelGeometry, gussetGeometry, wallGeometry, beadGeometry, bandGeometry, bandFrames, bulge, gussetBow, pathFrame, densify, cmUV, quiltLift, quiltLines, spanAt } from './shapes3d.js';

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

/* ---------- the soft shadow right under the bag ---------- */
function contactMaterial(w, d, round, m) {
  return keep(`contact|${round ? 1 : 0}|${w.toFixed(1)}|${d.toFixed(1)}`, () => {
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
// along each, slanted as a pricking iron slants them, standing out of the surface.
function stitches(lines, pitch, mat) {
  const items = [], A = new THREE.Vector3(), B = new THREE.Vector3(), n0 = new THREE.Vector3(), n1 = new THREE.Vector3();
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
      for (; s < len; s += pitch) items.push([A.clone().addScaledVector(dir, s), dir, ns ? n0.clone().lerp(n1, s / len).normalize() : n0.clone().normalize()]);
      carry = s - len;
    }
  }
  if (!items.length) return null;
  const im = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), mat, items.length);
  const m4 = new THREE.Matrix4(), sc = new THREE.Vector3(0.05, pitch * 0.42, 0.032), box = new THREE.Box3();
  items.forEach(([p, d, n], i) => {
    const along = d.clone().addScaledVector(n, -d.dot(n)).normalize().applyAxisAngle(n, 0.42), across = new THREE.Vector3().crossVectors(along, n);
    im.setMatrixAt(i, m4.makeBasis(across, along, n).scale(sc).setPosition(p));
    box.expandByPoint(p);
  });
  // bounds for the whole set, so it is culled (and the camera fitted) by where the stitches are, not the one sphere
  box.expandByScalar(0.3);
  im.geometry.boundingBox = box;
  im.geometry.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  im.receiveShadow = true;
  return im;
}

/* ---------- the bag ---------- */
// Build the design st into group, after freeing what was there. Returns where the strap or handle peaks
// (for its drag handle), or null.
export function buildBag(st, group) {
  disposeTree(group);
  const g = geo(st), flap = hasFlap(st.style), pouch = g.s === 'pouch', bucket = g.s === 'bucket';
  const t = st.thick / 10, e = st.edge / 10, D = g.D, H = g.H, W2 = g.Wt / 2, q = st.quilt > 0 ? st.quilt : 0, OFF = 0.012;
  const add = (geom, m, cast = true, parent = group) => {
    const me = new THREE.Mesh(geom, m);
    me.castShadow = cast;
    me.receiveShadow = true;
    parent.add(me);
    return me;
  };
  const metal = keep('metal|' + st.hwFinish, () => new THREE.MeshStandardMaterial({ color: lin(HW[st.hwFinish] || HW.gold), metalness: 1, roughness: 0.22 }));
  const leather = (part) => { const L = leatherOf(st, part); return keep(`leather|${L.t}|${L.c}`, () => leatherMaterial(L.t, L.c)); };
  // the inside: the lining, or on an unlined bag the leather's flesh side, a shade paler
  const lining = (part) => {
    const L = leatherOf(st, part), c = LINING_COL[st.lining] || (st.lining === 'microsuede' ? shade(st.lcol, -0.3) : shade(L.c, L.t === 'vegtan' ? 0.3 : 0.12));
    return keep('lining|' + c, () => new THREE.MeshStandardMaterial({ color: lin(c), roughness: 0.95, envMapIntensity: 0.45, side: THREE.BackSide }));
  };
  // a piece of leather: its grain side out, the lining in
  const shell = (geom, part) => { add(geom, leather(part)); add(geom, lining(part), false); };
  // painted edges: the chosen edge paint, or a shade darker than the leather (burnished veg-tan darkens more)
  const edgePaint = (part) => {
    const L = leatherOf(st, part), c = st.edgeCol || shade(L.c, L.t === 'vegtan' ? -0.3 : -0.14);
    return keep('edge|' + c, () => new THREE.MeshPhysicalMaterial({ color: lin(c), roughness: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.35 }));
  };
  // a bead along points, with rounded ends
  const bead = (pts, r, m, closed = false) => {
    add(beadGeometry(pts, r, closed), m);
    if (!closed) for (const p of [pts[0], pts.at(-1)]) add(new THREE.SphereGeometry(r, 10, 8), m).position.fromArray(p);
  };
  const lines = [];
  // a stitch line on a face: points in (x, y) lifted onto the face by zOf, which faces nz (1 front, -1 back)
  const onFace = (pts2, zOf, nz, closed = false) => {
    const d = densify(pts2, 0.5, closed);
    lines.push({ pts: d.map(([x, y]) => [x, y, zOf(x, y) + nz * OFF]), n: [0, 0, nz], closed });
  };

  // how far each panel bows out at (x, y): soft leathers more, a pouch most; quilting puffs on top of that
  const poly = g.prof, minWH = Math.min(g.W, H), puffOf = (part) => LT[leatherOf(st, part).t].puff, backPart = flap ? 'flap' : 'body';
  const frontPuff = pouch ? 0.05 * minWH : puffOf('body') * minWH, backPuff = pouch ? frontPuff : puffOf(backPart) * minWH;
  const fade = e + 0.6, qDepth = 0.05 * q, qFront = q ? quiltLift(poly, q, qDepth, fade) : null;
  const frontB = bulge(poly, frontPuff), backB = bulge(poly, backPuff);
  const frontZ = (x, y) => D / 2 + frontB(x, y) + (qFront ? qFront(x, y) : 0);
  const backZ = (x, y) => -(D / 2 + backB(x, y) + (qFront ? qFront(x, y) : 0));
  // flap styles: the back + flap piece runs up the back, over a fold onto the top, over a fold at the front and
  // down over the front, lying on it as far out as the front bows (and over the tops of any quilting)
  const yTop = H + 0.75 * t, gap = 1.5 * t + (qFront ? qDepth : 0), yF = yTop - gap;
  const fo = flapOutline(g).map(([x, y]) => [x, y + yF]), qFlap = q && flap ? quiltLift(fo, q, qDepth, fade) : null;
  const flapZ = (x, y) => D / 2 + frontB(x, y) + gap + (qFlap ? qFlap(x, y) : 0);
  const R1 = g.W / 2, R2 = g.Wt / 2, rAt = (y) => R1 + ((R2 - R1) * y) / H;
  const qWall = q && bucket ? quiltLift([[-Math.PI * R1, 0], [Math.PI * R1, 0], [Math.PI * R2, H], [-Math.PI * R2, H]], q, qDepth, fade) : null;
  const fine = (n, len) => (q ? Math.ceil(len / 0.4) : n); // quilted panels need a finer grid for their puffs

  if (bucket) {
    shell(wallGeometry(R1, R2, H, { rows: q ? Math.ceil(H / 0.4) : 1, lift: qWall }), 'body');
    const base = new THREE.CircleGeometry(R1, 96), bu = base.attributes.uv;
    base.rotateX(Math.PI / 2); // faces down; its lining faces up, into the bag
    base.translate(0, 0.05, 0);
    for (let i = 0; i < bu.count; i++) bu.setXY(i, (bu.getX(i) - 0.5) * g.W, (bu.getY(i) - 0.5) * g.W);
    shell(base, 'sides');
    const ring = (r, y, n = 160) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI; return [Math.sin(a) * r, y, Math.cos(a) * r]; });
    bead(ring(R1, 0.9 * t), 0.9 * t, edgePaint('sides'), true);
    bead(ring(R2, H), 0.9 * t, edgePaint('body'), true);
    // stitching round the base and the top, and up the back seam
    const wallPt = (u, y, r0 = rAt(y)) => { const a = u / r0, r = r0 + (qWall ? qWall(u, y) : 0) + OFF; return [[Math.sin(a) * r, y, Math.cos(a) * r], [Math.sin(a), 0, Math.cos(a)]]; };
    for (const y of [e, H - e]) {
      const r0 = rAt(y), n = Math.max(48, Math.round((2 * Math.PI * r0) / 0.5)), pts = [], ns = [];
      for (let i = 0; i < n; i++) { const [p, nn] = wallPt(-Math.PI * r0 + (2 * Math.PI * r0 * i) / n, y, r0); pts.push(p); ns.push(nn); }
      lines.push({ pts, ns, closed: true });
    }
    { const pts = [], ns = []; for (let k = 0; k <= 24; k++) { const y = e + ((H - 2 * e) * k) / 24, r = rAt(y) + OFF; pts.push([0, y, -r]); ns.push([0, 0, -1]); } lines.push({ pts, ns }); }
    if (q) {
      const lo = rAt(e), hi = rAt(H - e);
      for (const seg of quiltLines([[-Math.PI * lo + e, e], [Math.PI * lo - e, e], [Math.PI * hi - e, H - e], [-Math.PI * hi + e, H - e]], q)) {
        const d = densify(seg, 0.5).map(([u, y]) => wallPt(u, y));
        lines.push({ pts: d.map((x) => x[0]), ns: d.map((x) => x[1]) });
      }
    }
  } else {
    const nx = fine(36, g.W), ny = fine(28, H);
    shell(panelGeometry(poly, { z: D / 2, dir: 1, puff: frontPuff, nx, ny, lift: qFront }), 'body');
    shell(panelGeometry(poly, { z: -D / 2, dir: -1, puff: backPuff, nx, ny, lift: qFront }), backPart);
    const path = densify(poly, 1); // the U from the top left, round the base, to the top right: the seam line
    if (pouch) bead(path.map(([x, y]) => [x, y, 0]), D / 2 + 0.06, leather('body')); // a pouch's rolled seam
    else {
      const gPuff = puffOf('sides') * Math.min(H, 2 * D) * 0.6;
      shell(gussetGeometry(path, D, { puff: gPuff }), 'sides');
      // the seams: a painted bead where panel and gusset meet, a leather welt, or (turned) only a softened corner
      const Rb = Math.max(g.R, 0.35), seam = roundPoly(frontBase(g), [0, Rb, Rb, 0]);
      for (const [z, part] of [[D / 2, 'body'], [-D / 2, backPart]]) {
        const pts = seam.map(([x, y]) => [x, y, z]);
        if (st.seamType === 'welted') bead(pts, 1.6 * t, leather('sides'));
        else if (st.seamType === 'turned') bead(pts, 0.4 * t, leather(part));
        else bead(pts, 0.9 * t, edgePaint(part));
      }
      if (st.seamType !== 'turned') {
        // the gusset's two rows of stitching, e in from each seam, ending where the panels' stitching turns
        const f = pathFrame(path), bow = gussetBow(f, gPuff), rows = path.map((p, i) => i).filter((i) => path[i][1] <= H - e + 1e-6);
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
      onFace(fs, frontZ, 1, true);
      onFace(fs, backZ, -1, true);
    }
    if (q) for (const seg of quiltLines(frontStitch(g, e), q)) { onFace(seg, frontZ, 1); onFace(seg, backZ, -1); }

    if (!flap) {
      // the open top's cut edge, painted all round
      const rr = Math.min(0.5, D / 4), rim = roundPoly([[-W2, -D / 2], [W2, -D / 2], [W2, D / 2], [-W2, D / 2]], [rr, rr, rr, rr]);
      bead(rim.map(([x, z]) => [x, H, z]), 0.9 * t, edgePaint('body'), true);
    } else {
      const r1 = gap, r2 = 0.75 * t, mid = 0.5 * t;
      const top = cmUV(new THREE.PlaneGeometry(g.Wt, D - r2), g.Wt, D - r2);
      top.rotateX(-Math.PI / 2);
      top.translate(0, yTop, r2 / 2);
      shell(top, 'flap');
      // the two folds, each a quarter round about the x axis: a0 is where it starts (0 out of the front, π/2 up)
      const fold = (r, yc, zc, a0) => {
        const c = cmUV(new THREE.CylinderGeometry(r, r, g.Wt, 10, 1, true, a0, Math.PI / 2), (r * Math.PI) / 2, g.Wt);
        c.rotateZ(Math.PI / 2);
        c.translate(0, yc, zc);
        shell(c, 'flap');
      };
      fold(r1, yF, D / 2, 0);
      fold(r2, H, -D / 2 + r2, Math.PI / 2);
      const dense = !!qFlap;
      shell(panelGeometry(fo, { z: 0, dir: 1, nx: dense ? Math.ceil(g.Wt / 0.4) : 30, ny: dense ? Math.ceil(g.F / 0.4) : 18, lift: flapZ }), 'flap');
      // the piece's cut edge, at the middle of its thickness: up over the back fold, along the top, over the front
      // fold, down and round the flap, and back the same way on the other side
      const arc = (r, yc, zc, a0, a1, x) => Array.from({ length: 7 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / 6; return [x, yc + r * Math.sin(a), zc + r * Math.cos(a)]; });
      const side = (x) => [...arc(r2 - mid, H, -D / 2 + r2, Math.PI, Math.PI / 2, x), ...arc(r1 - mid, yF, D / 2, Math.PI / 2, 0, x)];
      const freeEdge = densify([...fo.slice(1), fo[0]], 0.5).map(([x, y]) => [x, y, flapZ(x, y) - mid]);
      bead([...side(W2), ...freeEdge, ...side(-W2).reverse()], 0.55 * t, edgePaint('flap'));
      // the flap's stitching: down one side, round the bottom and up the other
      const fl = flapStitch(g, e);
      onFace(subPath(fl, fl[1], fl[0]).map(([x, y]) => [x, y + yF]), flapZ, 1);
      if (qFlap) for (const seg of quiltLines(fl.map(([x, y]) => [x, y + yF]), q)) onFace(seg, flapZ, 1);
    }
    if (pouch) {
      // the zip: tape, teeth, and a slider with its pull hanging over the front
      const zw = g.Wt - 1.2, xs = zw / 2 - 1.4;
      const tape = keep('zip|tape', () => new THREE.MeshStandardMaterial({ color: lin('#2a2521'), roughness: 0.85 }));
      add(new RoundedBoxGeometry(zw, 0.2, 0.95, 2, 0.08), tape).position.set(0, H + 0.08, 0);
      add(new THREE.BoxGeometry(zw - 0.3, 0.24, 0.34), metal).position.set(0, H + 0.15, 0);
      add(new RoundedBoxGeometry(1.1, 0.42, 0.75, 2, 0.14), metal).position.set(xs, H + 0.3, 0);
      const pull = add(new RoundedBoxGeometry(0.6, 2.2, 0.14, 2, 0.06), metal);
      pull.position.set(xs, H - 0.7, D / 2 + 0.32);
      pull.rotation.x = -0.18;
    }
  }

  /* ---------- straps and handles ---------- */
  let strapTop = null;
  const sw = g.S, chain = hasChain(st), bandT = Math.max(0.2, 2 * t);
  // the curve through pts whose length is len, found by trying heights h
  const fitLen = (mk, len) => {
    let lo = 0.5, hi = 300;
    for (let i = 0; i < 28; i++) { const m = (lo + hi) / 2; if (mk(m).getLength() < len) lo = m; else hi = m; }
    return mk((lo + hi) / 2);
  };
  const curve = (pts, z = 0) => new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, z)));
  // a flat strap through pts (each [x, y, z]), its face looking along ups, stitched down both edges on both faces
  const band = (pts, ups, width, part, stitched = true) => {
    add(bandGeometry(pts, ups, width, bandT), leather(part));
    const es = Math.min(e, width * 0.3), fr = bandFrames(pts, ups);
    if (stitched && width - 2 * es > 0.3) for (const s of [1, -1]) for (const k of [1, -1]) {
      lines.push({
        pts: pts.map((p, i) => { const { a, n } = fr[i]; return [0, 1, 2].map((d) => p[d] + a[d] * k * (width / 2 - es) + n[d] * s * (bandT / 2 + OFF)); }),
        ns: fr.map(({ n }) => n.map((v) => v * s)),
      });
    }
  };
  const along = (c, step = 0.6) => c.getSpacedPoints(Math.max(24, Math.round(c.getLength() / step))).map((v) => [v.x, v.y, v.z]);
  const chainAlong = (pts) => {
    const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), len = c.getLength(), n = Math.floor(len / 1.5);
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
    group.add(im);
    // a woven chain has a leather lace through it
    if (st.chain === 'woven') add(cmUV(new THREE.TubeGeometry(c, Math.max(60, Math.round(len * 2)), 0.28, 8, false), len, 1.76), leather('strap'));
  };

  if (g.s === 'tote' || g.s === 'box') {
    // two flat handles, one on the front and one on the back, lying on the panel where they are stitched to it
    const a = g.Wt * 0.22;
    for (const zs of [1, -1]) {
      const zOf = zs > 0 ? frontZ : backZ, c = fitLen((h) => curve([[-a, H - 4], [-a, H], [-a * 0.85, H + h * 0.6], [0, H + h], [a * 0.85, H + h * 0.6], [a, H], [a, H - 4]]), g.L);
      const pts = along(c).map(([x, y]) => [x, y, zOf(x, Math.min(y, H)) + zs * (bandT / 2 + 0.03)]);
      if (chain) chainAlong(pts);
      else band(pts, pts.map(() => [0, 0, zs]), sw, 'strap');
      if (zs > 0) { const top = c.getPoint(0.5); strapTop = new THREE.Vector3(top.x, top.y, D / 2 + bandT / 2); }
      // branded rivets at the handle ends
      if (st.engrave) for (const x of [-a, a]) {
        const r = add(new THREE.SphereGeometry(0.42, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), metal);
        r.scale.set(1, 0.4, 1);
        r.rotation.x = (zs * Math.PI) / 2;
        r.position.set(x, H - 3, zOf(x, H - 3) + zs * (chain ? 0.02 : bandT + 0.04));
      }
    }
  } else if (g.s === 'crossbody' || bucket) {
    // a flat strap between two D-rings, each held by a tab stitched to the side
    const outside = (y) => (bucket ? rAt(Math.min(y, H)) : spanAt(poly, Math.min(y, H))[1]);
    const yb = H + 0.5, hw = sw / 2 + 0.12, xr = outside(H) + bandT + 0.22;
    for (const sx of [1, -1]) {
      const tab = densify([[H - 3, 0], [yb + 0.15, 0]], 0.4).map(([y]) => [sx * (outside(y) + bandT / 2 + 0.1), y, 0]);
      band(tab, tab.map(() => [sx, 0, 0]), Math.min(sw * 0.9, D > 2 ? D - 0.6 : sw), 'strap', false);
      // the D-ring: its curve rises from the bar's back end over to its front end, and the bar closes it
      const ring = Array.from({ length: 13 }, (_, i) => { const f = Math.PI - (Math.PI * i) / 12; return [sx * xr, yb + hw * Math.sin(f), hw * Math.cos(f)]; });
      add(beadGeometry(ring, 0.13, true), metal);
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
    // rolled handles, their ends held by tabs on the top
    const two = g.s === 'twohandle', tr = Math.max(0.45, sw * (two ? 0.42 : 0.45)), a = g.Wt * (two ? 0.21 : 0.2), y0 = yTop + 0.9;
    for (const z of two ? [D / 2 - 1.2, -D / 2 + 1.2] : [0]) {
      const c = fitLen((h) => curve([[-a, y0 - 1], [-a, y0], [-a * 0.95, y0 + h * 0.6], [-a * 0.5, y0 + h * 0.95], [0, y0 + h], [a * 0.5, y0 + h * 0.95], [a * 0.95, y0 + h * 0.6], [a, y0], [a, y0 - 1]], z), g.L);
      add(cmUV(new THREE.TubeGeometry(c, 120, tr, 14, false), c.getLength(), 2 * Math.PI * tr), leather('strap'));
      if (z >= 0) strapTop = c.getPoint(0.5);
      for (const x of [-a, a]) {
        const depth = two ? 1.6 : D * 0.5, tab = cmUV(new RoundedBoxGeometry(tr * 3, 0.45, depth, 2, 0.12), tr * 3, depth);
        tab.translate(x, yTop + 0.22, z);
        add(tab, leather('strap'));
      }
    }
  }

  /* ---------- the logo ---------- */
  if (st.logo !== 'none') {
    const pl = logoPlace(st, g), flip = pl.pos === 'back' ? -1 : 1, fin = st.finish;
    const col = leatherOf(st, flap && (pl.pos === 'flap' || pl.pos === 'back') ? 'flap' : 'body').c;
    // a point on the bag's surface, lifted l off it: (x, y) on a panel, or round the bucket's wall
    const place = bucket
      ? (u, y, l) => { const r0 = rAt(y), a = u / r0, r = r0 + (qWall ? qWall(u, y) : 0) + l; return [Math.sin(a) * r, y, Math.cos(a) * r]; }
      : pl.pos === 'flap' ? (x, y, l) => [x, y, flapZ(x, y) + l] : pl.pos === 'back' ? (x, y, l) => [x, y, backZ(x, y) - l] : (x, y, l) => [x, y, frontZ(x, y) + l];
    // the logo as a decal bent to the surface (mirrored on the back, so it reads the right way round from behind)
    const decal = (m, l = 0.03) => {
      const geom = new THREE.PlaneGeometry(pl.w, pl.h, 12, 12), p = geom.attributes.position;
      for (let i = 0; i < p.count; i++) p.setXYZ(i, ...place(pl.x + flip * p.getX(i), pl.y + p.getY(i), l));
      geom.computeVertexNormals();
      add(geom, m, false);
    };
    const art = (k, make) => keep(`logo|${st.logo}|${k}`, () => { const m = make(); m.alphaMap = new THREE.CanvasTexture(logoCanvas(st.logo).c); return m; });
    if (fin === 'plate') {
      const pw = pl.w * 1.25, ph = pl.h * 1.25 + (pl.h < pl.w / 2 ? 0.8 : 0.6), [X, Y, Z] = place(pl.x, pl.y, 0.16);
      const plate = add(new RoundedBoxGeometry(pw, ph, 0.28, 2, 0.1), metal);
      plate.position.set(X, Y, Z);
      if (bucket) plate.rotation.y = pl.x / rAt(pl.y);
      const text = new THREE.Mesh(new THREE.PlaneGeometry(pl.w, pl.h), art('plate', () => new THREE.MeshStandardMaterial({ color: 0x4a3410, transparent: true, alphaTest: 0.3, roughness: 0.6 })));
      text.position.set(X, Y, Z + flip * 0.145);
      if (flip < 0) text.rotation.y = Math.PI;
      group.add(text);
    } else if (fin === 'foil') decal(art('foil', () => new THREE.MeshStandardMaterial({ color: lin('#e3c063'), metalness: 0.85, roughness: 0.3, emissive: new THREE.Color(0x3a2a06), transparent: true, alphaTest: 0.3 })));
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
    // hung near the top left of the front
    const grp = new THREE.Group(), y = H - 0.5;
    if (bucket) { const a = -0.5, r = R2 + 0.6; grp.position.set(Math.sin(a) * r, y, Math.cos(a) * r); grp.rotation.y = a; }
    else { const x = -W2 + 1.2; grp.position.set(x, y, (flap ? flapZ(x, y) : frontZ(x, y)) + 0.55); }
    group.add(grp);
    const ring = add(new THREE.TorusGeometry(0.7, 0.12, 10, 28), metal, true, grp);
    ring.rotation.y = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.07, 0.07, 1.6, 8), metal, true, grp).position.y = -1.4;
    if (st.charm === 'disc') {
      const d = add(new THREE.CylinderGeometry(1.6, 1.6, 0.22, 48), metal, true, grp);
      d.rotation.x = Math.PI / 2;
      d.position.y = -3.6;
      engraved(2.4, 2.4, 0, -3.6, 0.115, grp);
    } else {
      const sh = new THREE.Shape(roundPoly([[-1.6, 0], [1.6, 0], [1.6, -5], [-1.6, -5]], [0, 0, 0.8, 0.8]).map((p) => new THREE.Vector2(p[0], p[1])));
      const tg = add(new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 }), leather('body'), true, grp);
      tg.position.set(0, -2.1, -0.1);
      const L = leatherOf(st, 'body'), { c } = logoCanvas(st.logo === 'none' ? 'mono' : st.logo);
      const dm = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), keep(`logo|tag|${st.logo}|${L.c}`, () => new THREE.MeshStandardMaterial({ color: lin(shade(L.c, -0.5)), alphaMap: new THREE.CanvasTexture(c), transparent: true, alphaTest: 0.3 })));
      dm.position.set(0, -4.4, 0.1);
      grp.add(dm);
      add(new THREE.TorusGeometry(0.35, 0.1, 8, 20), metal, true, grp).position.set(0, -2.6, 0.1);
    }
  }
  if (flap && st.clasp !== 'none') {
    const yb = yF - g.F;
    if (st.clasp === 'turnlock') {
      // the plate on the front below the flap, and the ring and turn piece through the flap
      const py = yb - 0.2, pz = frontZ(0, py), plate = add(new RoundedBoxGeometry(3.4, 2.4, 0.35, 2, 0.12), metal);
      plate.position.set(0, py, pz + 0.12);
      if (st.engrave) engraved(2.6, 1.0, 0, yb - 0.85, pz + 0.3);
      const ring = add(new THREE.TorusGeometry(1.1, 0.22, 12, 32), metal);
      ring.scale.set(1.25, 0.8, 1);
      ring.position.set(0, yb + 0.5, flapZ(0, yb + 0.5) + 0.15);
      add(new RoundedBoxGeometry(0.55, 1.7, 0.55, 2, 0.15), metal).position.set(0, yb + 0.5, flapZ(0, yb + 0.5) + 0.45);
    } else {
      const d = add(new THREE.CylinderGeometry(0.9, 0.9, 0.25, 36), metal);
      d.rotation.x = Math.PI / 2;
      d.position.set(0, yb + 1.4, flapZ(0, yb + 1.4) + 0.12);
    }
  }

  /* ---------- stitches, and the shadow under the bag ---------- */
  const threadCol = ['#d9b48a', '#e6ded0'].includes(st.lcol) ? '#7a4e26' : '#ece3d2';
  const im = stitches(lines, st.pitch / 10, keep('thread|' + threadCol, () => new THREE.MeshStandardMaterial({ color: lin(threadCol), roughness: 0.55 })));
  // the stitches lie on the other parts, so they are left out of the view's framing (they run up the strap too)
  if (im) { im.userData.onParts = true; group.add(im); }
  const m = 2.4, fw = g.W, fd = bucket ? g.W : pouch ? D + 0.3 : D;
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(fw + 2 * m, fd + 2 * m), contactMaterial(fw, fd, bucket, m));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  shadow.renderOrder = -1;
  shadow.userData.nofit = true;
  group.add(shadow);

  withUv2(group);
  freeUnused();
  return { strapTop };
}
