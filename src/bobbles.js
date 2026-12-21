// The bobble stitch's bobbles. A bobble stands nearly a centimetre off the fabric, so drawing it into the fabric's
// picture is not enough: from any distance it reads as a printed dot. Here each bobble is a real shape that
// stands on the piece, catches the light and casts a shadow: five strands of yarn side by side, gathered at both
// ends. Where they stand is worked out in the fabric's own centimetres (a geometry's uv), so they follow any piece.
import * as THREE from 'three';

// pitch: a bobble every pitch cm along a row and a row of them every pitch cm up (every second stitch of every
// second row); a, b, h: half a bobble's width and height, and how far it stands off the fabric; clear: the plain
// fabric kept between a bobble's foot and the edge of its piece, where the piece is joined to the next
export const BOBBLE = { pitch: 2.5, a: 0.84, b: 0.94, h: 0.85, clear: 0.3 };

// Where bobbles stand on a piece, each { p: its foot, n: the way the piece faces there, t: along the row }, all
// as [x, y, z]. Row m lies (m + 0.25) pitches up the fabric (v) and its bobbles a pitch apart along it (u), every
// other row half a pitch along; u0 and v0 move the whole lattice. A bobble is left out where its foot would reach
// past the edge of the piece, and where avoid(p, n) says something else is in the way.
// A piece worked in the round (a bucket's wall) has no edge where a row ends: around(v) gives the length round it
// at height v, its u running from minus half that to plus half. Each row then has as many bobbles as fit round it
// at about a pitch apart, spaced evenly, so no gap is left where the round closes.
export function bobbleSites(geometry, { avoid = null, u0 = 0, v0 = 0, clear = BOBBLE.clear, around = null } = {}) {
  const pos = geometry.attributes.position.array, uv = geometry.attributes.uv.array, nor = geometry.attributes.normal.array;
  const ix = geometry.index ? geometry.index.array : null, nt = Math.floor((ix ? ix.length : pos.length / 3) / 3), P = BOBBLE.pitch;
  // each triangle of the piece on the fabric: its corners' u and v, and twice its area there (0: a fold or a seam
  // of the mesh, which takes up no fabric)
  const F = new Float64Array(nt * 7), V = new Int32Array(nt * 3);
  let uMin = Infinity, vMin = Infinity, uMax = -Infinity, vMax = -Infinity;
  for (let t = 0; t < nt; t++) {
    const a = ix ? ix[3 * t] : 3 * t, b = ix ? ix[3 * t + 1] : 3 * t + 1, c = ix ? ix[3 * t + 2] : 3 * t + 2, o = 7 * t;
    const ua = (F[o] = uv[2 * a]), va = (F[o + 1] = uv[2 * a + 1]), ub = (F[o + 2] = uv[2 * b]), vb = (F[o + 3] = uv[2 * b + 1]), uc = (F[o + 4] = uv[2 * c]), vc = (F[o + 5] = uv[2 * c + 1]);
    const det = (ub - ua) * (vc - va) - (uc - ua) * (vb - va);
    V[3 * t] = a; V[3 * t + 1] = b; V[3 * t + 2] = c;
    if (Math.abs(det) < 1e-9) continue;
    F[o + 6] = det;
    uMin = Math.min(uMin, ua, ub, uc); uMax = Math.max(uMax, ua, ub, uc);
    vMin = Math.min(vMin, va, vb, vc); vMax = Math.max(vMax, va, vb, vc);
  }
  if (!(uMax > uMin && vMax > vMin)) return [];
  // the triangles by the squares of fabric (C across) each reaches into, so a point's triangle is found quickly
  const C = P / 2, gx = Math.floor((uMax - uMin) / C) + 1, gy = Math.floor((vMax - vMin) / C) + 1, start = new Int32Array(gx * gy + 1);
  const span = (t, each) => {
    const o = 7 * t;
    if (!F[o + 6]) return;
    const i0 = Math.floor((Math.min(F[o], F[o + 2], F[o + 4]) - uMin) / C), i1 = Math.floor((Math.max(F[o], F[o + 2], F[o + 4]) - uMin) / C);
    const j0 = Math.floor((Math.min(F[o + 1], F[o + 3], F[o + 5]) - vMin) / C), j1 = Math.floor((Math.max(F[o + 1], F[o + 3], F[o + 5]) - vMin) / C);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) each(j * gx + i);
  };
  for (let t = 0; t < nt; t++) span(t, (k) => { start[k + 1]++; });
  for (let k = 0; k < gx * gy; k++) start[k + 1] += start[k];
  const list = new Int32Array(start[gx * gy]), fill = start.slice(0, gx * gy);
  for (let t = 0; t < nt; t++) span(t, (k) => { list[fill[k]++] = t; });
  // how (u, v) divides between triangle t's corners (into w), or false when it lies outside it. A geometry keeps
  // its numbers to seven figures or so, so a point on an edge may come out a hair outside: tol allows for that.
  const w = [0, 0, 0], tol = 1e-4;
  const weights = (t, u, v) => {
    const o = 7 * t, ua = F[o], va = F[o + 1], det = F[o + 6];
    const w1 = ((u - ua) * (F[o + 5] - va) - (F[o + 4] - ua) * (v - va)) / det, w2 = ((F[o + 2] - ua) * (v - va) - (u - ua) * (F[o + 3] - va)) / det, w0 = 1 - w1 - w2;
    if (w0 < -tol || w1 < -tol || w2 < -tol) return false;
    w[0] = w0; w[1] = w1; w[2] = w2;
    return true;
  };
  const onPiece = (u, v) => {
    if (around) { const L = around(v); if (u > L / 2) u -= L; else if (u < -L / 2) u += L; }
    const i = Math.floor((u - uMin) / C), j = Math.floor((v - vMin) / C);
    if (i < 0 || j < 0 || i >= gx || j >= gy) return false;
    for (let q = start[j * gx + i], e = start[j * gx + i + 1]; q < e; q++) if (weights(list[q], u, v)) return true;
    return false;
  };
  const ru = BOBBLE.a + clear, rv = BOBBLE.b + clear;
  const foot = [[ru, 0], [-ru, 0], [0, rv], [0, -rv], [0.72 * ru, 0.72 * rv], [-0.72 * ru, 0.72 * rv], [0.72 * ru, -0.72 * rv], [-0.72 * ru, -0.72 * rv]];
  const sites = [], seen = new Set();
  for (let t = 0; t < nt; t++) {
    const o = 7 * t, det = F[o + 6];
    if (!det) continue;
    const lu = Math.min(F[o], F[o + 2], F[o + 4]), hu = Math.max(F[o], F[o + 2], F[o + 4]), lv = Math.min(F[o + 1], F[o + 3], F[o + 5]), hv = Math.max(F[o + 1], F[o + 3], F[o + 5]);
    for (let m = Math.ceil((lv - v0) / P - 0.25 - 1e-9); (m + 0.25) * P + v0 <= hv + 1e-9; m++) {
      const v = (m + 0.25) * P + v0, off = m % 2 ? 0.5 : 0, L = around ? around(v) : 0, n = around ? Math.max(1, Math.round(L / P)) : Infinity;
      const step = around ? L / n : P, first = (around ? -L / 2 : u0) + off * step;
      for (let i = Math.max(around ? 0 : -Infinity, Math.ceil((lu - first) / step - 1e-9)); i < n && first + i * step <= hu + 1e-9; i++) {
        const u = first + i * step;
        if (!weights(t, u, v)) continue;
        const [w0, w1, w2] = w, a = V[3 * t], b = V[3 * t + 1], c = V[3 * t + 2];
        if (!foot.every(([du, dv]) => onPiece(u + du, v + dv))) continue;
        const at = (arr, k) => arr[3 * a + k] * w0 + arr[3 * b + k] * w1 + arr[3 * c + k] * w2;
        const p = [at(pos, 0), at(pos, 1), at(pos, 2)];
        // a point on an edge two triangles share is found twice
        const key = Math.round(p[0] * 200) + ',' + Math.round(p[1] * 200) + ',' + Math.round(p[2] * 200);
        if (seen.has(key)) continue;
        seen.add(key);
        let n = [at(nor, 0), at(nor, 1), at(nor, 2)];
        const nl = Math.hypot(n[0], n[1], n[2]) || 1;
        n = [n[0] / nl, n[1] / nl, n[2] / nl];
        if (avoid && avoid(p, n)) continue;
        // along the row: the way u grows across this triangle, squared up to the way the piece faces
        const dvb = F[o + 3] - F[o + 1], dvc = F[o + 5] - F[o + 1];
        let tx = [0, 1, 2].map((k) => ((pos[3 * b + k] - pos[3 * a + k]) * dvc - (pos[3 * c + k] - pos[3 * a + k]) * dvb) / det);
        const d = tx[0] * n[0] + tx[1] * n[1] + tx[2] * n[2];
        tx = tx.map((x, k) => x - n[k] * d);
        const tl = Math.hypot(tx[0], tx[1], tx[2]);
        if (!(tl > 1e-9)) continue;
        sites.push({ p, n, t: tx.map((x) => x / tl) });
      }
    }
  }
  return sites;
}

// One bobble, standing on z = 0 and rising along z, its strands running along y: half a round cushion whose
// surface is drawn in between each strand and the next. Its colours darken the yarn down in those grooves and
// where the bobble meets the fabric.
export function bobbleGeometry(seg = 9, per = 4) {
  const { a, b, h } = BOBBLE, lobes = 5, nf = lobes * per, w = nf + 1, pos = [], col = [], idx = [];
  for (let j = 0; j <= seg; j++) {
    const th = (Math.PI * j) / seg, s = Math.pow(Math.sin(th), 0.7), y = -b * Math.cos(th);
    for (let i = 0; i <= nf; i++) {
      const ph = (Math.PI * i) / nf, crest = Math.abs(Math.sin(lobes * ph)), k = 1 - 0.13 * (1 - Math.sqrt(crest));
      const x = -0.95 * a * s * k * Math.cos(ph), z = h * s * k * Math.sin(ph);
      pos.push(x, y, z);
      const shade = 1 - 0.3 * (1 - crest) ** 2 - 0.34 * (1 - s * Math.sin(ph)) ** 3;
      col.push(shade, shade, shade);
    }
  }
  for (let j = 0; j < seg; j++) for (let i = 0; i < nf; i++) {
    const q = j * w + i;
    idx.push(q, q + 1, q + w, q + 1, q + w + 1, q + w);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// The soft shadow a bobble lays on the fabric round its foot, as a picture: dark under the bobble, fading out.
let shadowCanvas;
export function bobbleShadowTexture() {
  if (!shadowCanvas) {
    const N = 64, x = (shadowCanvas = document.createElement('canvas')).getContext('2d');
    shadowCanvas.width = shadowCanvas.height = N;
    const g = x.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.58, 'rgba(0,0,0,1)');
    g.addColorStop(0.8, 'rgba(0,0,0,.32)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, N, N);
  }
  return new THREE.CanvasTexture(shadowCanvas);
}

// Set a piece's bobbles and their shadows (the pair bobbleMeshes made) at sites: when they are made, and again when
// the piece they stand on has moved or bent.
export function placeBobbles([domes, shadows], sites) {
  const m4 = new THREE.Matrix4(), T = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3(), Q = new THREE.Vector3(), down = new THREE.Vector3(), box = new THREE.Box3();
  const size = new THREE.Vector3(2 * BOBBLE.a + 1.1, 2 * BOBBLE.b + 1.1, 1);
  sites.forEach(({ p, n, t }, i) => {
    N.fromArray(n);
    T.fromArray(t);
    B.crossVectors(N, T);
    Q.fromArray(p);
    domes.setMatrixAt(i, m4.makeBasis(T, B, N).setPosition(Q));
    box.expandByPoint(Q);
    // the shadow lies a little down the piece, as far as it stands upright: most of the light comes from above
    down.set(0, -1, 0).addScaledVector(N, N.y);
    Q.addScaledVector(down, 0.16).addScaledVector(N, 0.025);
    shadows.setMatrixAt(i, m4.makeBasis(T, B, N).scale(size).setPosition(Q));
  });
  // bounds for the whole set: it is drawn, and its shadow cast, by where all the bobbles are and not just the one shape
  box.expandByScalar(1.4);
  for (const im of [domes, shadows]) {
    im.instanceMatrix.needsUpdate = true;
    im.geometry.boundingBox = box.clone();
    im.geometry.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  }
}

// The bobbles at sites as two meshes to add to the piece's group: the bobbles themselves, and the soft shadow
// each lays on the fabric. null when there are none.
export function bobbleMeshes(sites, material, shadowMaterial) {
  if (!sites.length) return null;
  const pair = [new THREE.InstancedMesh(bobbleGeometry(), material, sites.length), new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), shadowMaterial, sites.length)];
  placeBobbles(pair, sites);
  for (const im of pair) im.userData.onParts = true; // they stand on the other parts: the view is framed without them
  pair[0].castShadow = pair[0].receiveShadow = true;
  pair[1].renderOrder = 1;
  return pair;
}
