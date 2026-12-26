// Leathers and stitches up close: every leather and crochet stitch as a lit sample in the chosen colour, with its
// cut edge (or the chain along a crochet fabric's top) and what it is like to work. The samples use the same material
// as the 3D bag (grain or stitches, their relief, where they shine, and the clear coat), under a light that follows
// the pointer, so they can be compared as under a lamp at the bench.
import * as THREE from 'three';
import { studioEnvironment } from './studio.js';
import { LT, CR, MAT, isCrochet, paletteOf, nearestColour, colourName, leatherFacts, crochetFacts } from './data.js';
import { rnd, grainCanvas, markingsSpan } from './grain.js';
import { leatherMaterial, bobbleMaterial, bobbleShadowMaterial, disposeMaterial } from './leather-material.js';
import { bobbleSites, bobbleMeshes } from './bobbles.js';

const W = 8, H = 6, CORNER = 0.6; // the sample piece and its rounded corners, in cm; its grain is the same size as on the bag
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

// a piece W × H cm with rounded corners, laid over a roll so the light runs across it; its uv is in cm from
// its middle, so a centred grain (an alligator's belly) has its middle row of scales down the middle
export function pieceGeometry() {
  const g = new THREE.PlaneGeometry(W, H, 80, 60), p = g.attributes.position, uv = g.attributes.uv, r = CORNER;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - 0.5) * W, (uv.getY(i) - 0.5) * H);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i);
    const cx = Math.sign(x) * (W / 2 - r), cy = Math.sign(y) * (H / 2 - r);
    if (Math.abs(x) > W / 2 - r && Math.abs(y) > H / 2 - r) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > r) { x = cx + (x - cx) / d * r; y = cy + (y - cy) / d * r; }
    }
    p.setXYZ(i, x, y, -x * x / 16);
  }
  g.computeVertexNormals();
  g.setAttribute('uv2', uv); // the grain's hollows (ambient occlusion) are read through a second uv set
  // a leather with a picture over its dye reads how worn each point is (burnish.js): a sample is as dyed to its edge
  g.setAttribute('wear', new THREE.BufferAttribute(new Float32Array(p.count), 1));
  return g;
}

// How much of the piece's height a picture takes in, in cm: the whole piece with a little room round it, or, filling
// the frame, the share f of it. The camera, which sees 26° from top to bottom, stands back until it sees just that.
const TAN = Math.tan(THREE.MathUtils.degToRad(13));
const viewHeight = (aspect, fill, f) => (fill ? Math.min(H * f, (W * f) / aspect) : Math.max(H * 1.08, (W * 1.08) / aspect));
// The piece's edge as a picture w × h of the whole piece shows it: [x, y] in pixels, in order round it.
export function pieceOutline(w, h) {
  const d = viewHeight(w / h, false) / 2 / TAN, pts = [];
  const add = (x, y) => { const s = 1 / ((d + (x * x) / 16) * TAN); pts.push([((1 + (x * s * h) / w) / 2) * w, ((1 - y * s) / 2) * h]); };
  for (let q = 0; q < 4; q++) {
    const cx = (q % 3 ? -1 : 1) * (W / 2 - CORNER), cy = (q < 2 ? 1 : -1) * (H / 2 - CORNER);
    for (let i = 0; i <= 8; i++) { const a = ((q + i / 8) * Math.PI) / 2; add(cx + CORNER * Math.cos(a), cy + CORNER * Math.sin(a)); }
    // the long edges bow in the picture, as the piece lies over a roll, so they take points of their own
    if (q % 2 === 0) for (let i = 1; i < 12; i++) add(cx * (1 - i / 6), Math.sign(cy) * (H / 2));
  }
  return pts;
}

// the studio: one small renderer shared by every sample; false where WebGL is not available
let S;
function studio() {
  if (S !== undefined) return S;
  try {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.8;
    const scene = new THREE.Scene();
    scene.environment = studioEnvironment(renderer);
    // given the graphics card back after it was taken from the page, the room's light is asked for again (studio.js)
    renderer.domElement.addEventListener('webglcontextrestored', () => { scene.environment = studioEnvironment(renderer); });
    scene.add(new THREE.HemisphereLight(0xfff3e0, 0x3a281c, 0.35));
    const key = new THREE.DirectionalLight(0xfff6ea, 1.1);
    scene.add(key);
    const mesh = new THREE.Mesh(pieceGeometry());
    scene.add(mesh);
    // the bobbles of bobble stitch stand on the piece as shapes of their own, as on the bag: three in one row and
    // two in the next; they are shown only on that stitch's sample
    const bobbles = new THREE.Group();
    bobbles.add(...bobbleMeshes(bobbleSites(mesh.geometry, { v0: 0.625 }), bobbleMaterial('#888888'), bobbleShadowMaterial()));
    bobbles.visible = false;
    scene.add(bobbles);
    S = { renderer, scene, key, mesh, bobbles, bobCol: '', cam: new THREE.PerspectiveCamera(26, 1, 1, 100), mats: new Map(), w: 0, h: 0 };
  } catch (e) {
    S = false;
  }
  return S;
}

// the same material as the bag's; the last few dozen are kept, so moving the light or going back a colour is quick
function sampleMat(k, col) {
  const key = k + col;
  if (!S.mats.has(key)) {
    if (S.mats.size >= 36) {
      for (const m of S.mats.values()) disposeMaterial(m);
      S.mats.clear();
    }
    S.mats.set(key, leatherMaterial(k, col, THREE.DoubleSide));
  }
  return S.mats.get(key);
}
// The colour to show material k in, when the chosen colour col is of leather (yarn false) or of yarn (true):
// col itself for the same kind, and the nearest colour of its own palette for the other.
const colourFor = (k, col, yarn) => (isCrochet(k) === yarn ? col : nearestColour(paletteOf(k), col));

// draw material k in colour col onto a 2D canvas, lit from a (-1 left … 1 right): the whole piece, or its middle filling the frame
function paint(canvas, k, col, a, fill) {
  const s = studio();
  if (!s) return false;
  const { width: w, height: h } = canvas;
  if (s.w !== w || s.h !== h) { s.renderer.setSize(w, h, false); s.w = w; s.h = h; }
  // filling the frame, a leather shows about 4 cm of its grain; stitches are far bigger, so crochet shows nearly the whole piece
  const cam = s.cam, vh = viewHeight(w / h, fill, isCrochet(k) ? 0.92 : 0.55);
  cam.aspect = w / h;
  cam.position.set(0, 0, vh / 2 / TAN);
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();
  s.mesh.material = sampleMat(k, col);
  s.bobbles.visible = k === 'bobble';
  if (s.bobbles.visible && s.bobCol !== col) {
    // the old yarn holds no texture, so there is nothing to free (see disposeMaterial)
    s.bobbles.children[0].material = bobbleMaterial((s.bobCol = col));
  }
  s.key.position.set(a * 9, 5, 7);
  s.renderer.render(s.scene, cam);
  const x = canvas.getContext('2d');
  x.clearRect(0, 0, w, h);
  x.drawImage(s.renderer.domElement, 0, 0);
  return true;
}

// the flat grain, cropped to fill a canvas, where WebGL is not available (bobble stitch with its bobbles drawn in,
// python with its markings, suede with its nap)
function flat(c, k, col) {
  const g = grainCanvas(k, col, undefined, k === 'bobble' || markingsSpan(k) > 0), N = g.width, s = Math.min(N, (N * c.width) / c.height);
  c.getContext('2d').drawImage(g, 0, 0, s, (s * c.height) / c.width, 0, 0, c.width, c.height);
}
// a canvas's place on the page, in device pixels: [width, height], or null while it is not shown
function place(c) {
  const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
  return w && h ? [w, h] : null;
}
// size a canvas to its place; false while it is not shown
function fit(c) {
  const at = place(c);
  if (!at) return false;
  if (c.width !== at[0] || c.height !== at[1]) [c.width, c.height] = at;
  return true;
}

// Do slow jobs in turns. next() gives the next job, a function, or null when none is left. Each frame does jobs
// until `budget` ms have gone, and always at least one; the rest wait for the next frame, so the page keeps
// answering in between. The function returned starts a pass. Starting one that is under way changes nothing: a
// pass asks next() afresh before every job, so it sees what has changed since it began.
export function inTurns(next, { frame = (f) => requestAnimationFrame(f), now = () => performance.now(), budget = 8 } = {}) {
  let waiting = false;
  const turn = () => {
    waiting = false;
    const t0 = now();
    for (let job = next(); job; job = next()) {
      job();
      if (now() - t0 >= budget) { waiting = true; frame(turn); return; }
    }
  };
  return () => { if (!waiting) { waiting = true; frame(turn); } };
}

// Every lit picture is drawn in these turns, and none all at once: a material's relief takes up to a quarter of a
// second to work out the first time it is drawn, and where 3D is drawn without a graphics card every picture takes
// a good part of a frame. The samples up close come first, while they are open, then the picker's swatches.
const turns = inTurns(nextJob);
function nextJob() {
  const job = (V && nextDraw()) || (thumbs && nextThumb());
  // the studio is set up in a turn of its own: without a graphics card, that alone takes a second
  return job && S === undefined ? () => { if (studio()) S.renderer.getContext().flush(); } : job || null;
}

// The material picker's swatches, each lit like the samples. They are canvases drawn straight from the
// 3D render (no image files made from it), and are drawn again when their size or the colour changes.
// One never drawn shows its plain colour until its turn, and one being recoloured keeps its picture until then.
// col is the chosen colour, yarn whether it is a yarn colour.
let thumbs = null;
export function leatherThumbs(el, col, yarn) {
  if (!thumbs) {
    thumbs = { el };
    new ResizeObserver(drawThumbs).observe(el);
  }
  Object.assign(thumbs, { col, yarn });
  drawThumbs();
}
const thumbColour = (c) => colourFor(c.parentElement.dataset.v, thumbs.col, thumbs.yarn);
function drawThumbs() {
  for (const c of thumbs.el.querySelectorAll('canvas')) c.style.background = thumbColour(c);
  turns();
}
// the next swatch whose picture is not of its present size and colour, as a job that draws it
function nextThumb() {
  for (const c of thumbs.el.querySelectorAll('canvas')) {
    const at = place(c), k = c.parentElement.dataset.v, col = thumbColour(c), key = at && `${at[0]}x${at[1]}${col}`;
    if (!at || c.dataset.drawn === key) continue;
    return () => {
      fit(c);
      c.dataset.drawn = key;
      if (!paint(c, k, col, -0.55, true)) flat(c, k, col);
    };
  }
  return null;
}

// The top edge of a crochet fabric: a chain of Vs, each one stitch.
function chainSVG(k, col) {
  const N = 360, w = 30, dark = shade(col, -0.28), light = shade(col, 0.16);
  let d = '';
  for (let x = -w; x < N + w; x += w) d += `M${x} 20q${w * 0.5} -13 ${w * 1.05} -2M${x} 20q${w * 0.5} 13 ${w * 1.05} 2`;
  return `<svg class="ledge" viewBox="0 0 ${N} 40" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="${d}" fill="none" stroke="${dark}" stroke-width="11" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="8" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${light}" stroke-width="2" stroke-linecap="round" transform="translate(0 -1.6)"/></svg>`;
}
// The cut edge, enlarged: the leather's thickness at 12 px a millimetre and the shape of its grain surface.
export function edgeSVG(k, col) {
  if (isCrochet(k)) return chainSVG(k, col);
  const t = LT[k], N = 360, base = 35, top = base - t.thick * 12, R = rnd(17 + k.length * 31), up = new Float32Array(N + 1);
  const bump = (x, w, h, pow = 1) => { for (let i = 0; i <= w; i++) { const j = Math.round(x + i); if (j <= N) up[j] = Math.max(up[j], h * Math.sin((Math.PI * i) / w) ** pow); } };
  if (k === 'pebbled') for (let x = 0; x < N; x += 7 + R() * 2) bump(x, 5 + R() * 4, 1.2 + R() * 1.1);
  else if (k === 'tumbled') for (let x = 0; x < N; x += 15 + R() * 6) bump(x, 12 + R() * 8, 2 + R() * 1.4, 0.5);
  else if (k === 'fine') for (let x = 0; x <= N; x++) up[x] = 0.9 * Math.abs(((x / 3) % 2) - 1);
  else if (k === 'croc') for (let x = 0; x < N; ) { const w = 18 + R() * 14; for (let i = 0; i <= w; i++) { const j = Math.round(x + i); if (j <= N) up[j] = Math.min(Math.min(i, w - i) * 1.3, 3 + 0.6 * Math.sin((Math.PI * i) / w)); } x += w; }
  else if (k === 'ostrich') { for (let x = 0; x <= N; x++) up[x] = 0.3 * R(); for (let x = 8 + R() * 20; x < N; x += 28 + R() * 26) bump(x - 5, 10, 3.2); }
  // overlapping scales, each rising gently to its tip and dropping to the next
  else if (k === 'python') for (let x = 0; x < N; ) { const w = 13 + R() * 5; for (let i = 0; i <= w; i++) { const j = Math.round(x + i); if (j <= N) up[j] = Math.max(up[j], 2.1 * (i / w) ** 1.6); } x += w; }
  else if (k === 'lizard') for (let x = 0; x < N; x += 6.5) bump(x, 6, 1.3, 0.6);
  else if (k === 'stingray') for (let x = 0; x < N; x += 4 + R() * 1.4) bump(x, 3.4 + R() * 1.2, 1.5 + R() * 0.7, 0.5);
  // flat-topped belly scales between deep grooves
  else if (k === 'gator') for (let x = 0; x < N; ) { const w = 30 + R() * 16; for (let i = 0; i <= w; i++) { const j = Math.round(x + i); if (j <= N) up[j] = Math.min(Math.min(i, w - i) * 1.6, 3.4 + 0.4 * Math.sin((Math.PI * i) / w)); } x += w + 1.5; }
  let d = `M0 ${base}`;
  for (let x = 0; x <= N; x++) d += `L${x} ${(top - up[x]).toFixed(2)}`;
  d += `L${N} ${base}Z`;
  let extra = '';
  if (k === 'suede') { // the nap: short fibres standing on the surface
    let f = '';
    for (let x = 1; x < N; x += 1.5) f += `M${x.toFixed(1)} ${top}l${((R() - 0.5) * 1.6).toFixed(2)} ${(-1 - R() * 2.2).toFixed(2)}`;
    extra = `<path d="${f}" stroke="${shade(col, 0.12)}" stroke-width="1" fill="none"/>`;
  } else if (t.clear >= 0.5) extra = `<path d="${d.replace(/^M0 [\d.]+/, `M0 ${top}`).replace(/L360 [\d.]+Z$/, '')}" stroke="#fff" stroke-opacity=".45" stroke-width=".8" fill="none"/>`; // the glaze
  return `<svg class="ledge" viewBox="0 0 ${N} 40" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="eg-${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}"/><stop offset=".55" stop-color="${shade(col, -0.22)}"/><stop offset="1" stop-color="${shade(col, 0.22)}"/></linearGradient></defs><path d="${d}" fill="url(#eg-${k})"/>${extra}</svg>`;
}

/* ---------- the dialog ---------- */
let V = null;
// get() returns the design; chooseLeather(k) and chooseColour(hex) change it; pause(on) stops the bag's own 3D while the samples show
export function initLeathers({ get, chooseLeather, chooseColour, pause }) {
  const dlg = $('leathers'), grid = $('lgrid'), cols = $('lcolors');
  V = { dlg, grid, cols, get, key: null, a: -0.6, anim: 0, hover: null, tick: 0, when: new Map() };
  const card = (k, facts) => `<button class="lcard" data-v="${k}" aria-pressed="false"><canvas class="lsample" aria-hidden="true"></canvas><span class="ledgew"></span><span class="lname">${esc(MAT[k].n)}</span><span class="llook">${esc(MAT[k].look)}</span><span class="lfacts">${facts.filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('')}</span><span class="lfeel">${esc(MAT[k].feel)}</span></button>`;
  const leather = (k) => { const f = leatherFacts(k); return card(k, [f.finish, f.shape, f.edges, f.thick, f.extra, f.skin]); };
  const stitch = (k) => { const f = crochetFacts(k); return card(k, [f.yarn, f.hook, f.gauge, f.thick, f.use]); };
  grid.innerHTML = `<h3>Leathers</h3>${Object.keys(LT).map(leather).join('')}<h3>Crochet stitches</h3>${Object.keys(CR).map(stitch).join('')}`;
  grid.onclick = (e) => { const b = e.target.closest('.lcard'); if (b) chooseLeather(b.dataset.v); };
  cols.onclick = (e) => { const b = e.target.closest('button'); if (b) chooseColour(b.dataset.c); };
  // the light follows the pointer across a sample; on a touch screen, slide sideways along one
  grid.addEventListener('pointermove', (e) => {
    V.hover = e.target.closest('.lcard');
    if (!V.hover) return;
    const r = V.hover.firstElementChild.getBoundingClientRect();
    cancelAnimationFrame(V.anim);
    light(((e.clientX - r.left) / r.width) * 2 - 1);
  });
  grid.addEventListener('pointerleave', () => { V.hover = null; });
  // a sample that comes into view, or changes size, is drawn before those out of view
  dlg.addEventListener('scroll', turns, { passive: true });
  new ResizeObserver(turns).observe(grid);
  $('leathersOpen').onclick = () => {
    dlg.showModal();
    pause(true);
    syncLeathers(get());
    grid.querySelector('[aria-pressed=true]')?.focus();
    sweep();
  };
  $('leathersClose').onclick = () => dlg.close();
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => { cancelAnimationFrame(V.anim); pause(false); });
}
function light(a) {
  V.a = Math.max(-1, Math.min(1, a));
  turns();
}
// on opening, the light passes once across the samples, so the grain and the shine show
function sweep() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return light(-0.6);
  const t0 = performance.now();
  const step = (now) => {
    const u = Math.min(1, (now - t0) / 1600);
    light(-0.95 + 1.45 * (0.5 - Math.cos(Math.PI * u) / 2));
    if (u < 1) V.anim = requestAnimationFrame(step);
  };
  V.anim = requestAnimationFrame(step);
}
const cards = () => V.grid.querySelectorAll('.lcard');
// Which sample to draw next: its place in the list, or -1 when every picture is up to date. Each sample says whether
// its picture is out of date (stale), whether it is in view (seen), whether the pointer is on it (hover), and when
// it was last drawn (at: a count that goes up with every drawing; 0 if never).
// Those in view come first: one with no picture yet, then the one under the pointer, then the one drawn longest
// ago. Those out of view follow, again the one drawn longest ago first.
export function nextSample(list) {
  let best = -1, least = Infinity;
  list.forEach((s, i) => {
    if (!s.stale) return;
    const rank = s.seen ? (!s.at ? 0 : s.hover ? 1 : 2 + s.at) : 1e12 + s.at;
    if (rank < least) { least = rank; best = i; }
  });
  return best;
}
// the next sample up close whose picture is not of its present size, colour and light, as a job that draws it
function nextDraw() {
  if (!V.dlg.open) return null;
  const { ltype, lcol } = V.get(), yarn = isCrochet(ltype), box = V.dlg.getBoundingClientRect();
  const list = [...cards()].map((card) => {
    const c = card.firstElementChild, k = card.dataset.v, col = colourFor(k, lcol, yarn), at = place(c), r = c.getBoundingClientRect();
    const key = at && `${at[0]}x${at[1]}${col}@${V.a}`;
    return { c, k, col, key, stale: !!at && c.dataset.drawn !== key, seen: r.bottom > box.top && r.top < box.bottom, hover: card === V.hover, at: V.when.get(c) || 0 };
  });
  const s = list[nextSample(list)];
  return s ? () => {
    fit(s.c);
    s.c.dataset.drawn = s.key;
    V.when.set(s.c, ++V.tick);
    if (!paint(s.c, s.k, s.col, V.a, false)) flat(s.c, s.k, s.col);
  } : null;
}
// a sample not yet drawn: the piece's own shape in its plain colour
function blank(c, col) {
  const x = c.getContext('2d');
  x.clearRect(0, 0, c.width, c.height);
  x.beginPath();
  for (const [px, py] of pieceOutline(c.width, c.height)) x.lineTo(px, py);
  x.closePath();
  x.fillStyle = col;
  x.fill();
}
// keep the open dialog in step with the design: the chosen leather and colour
export function syncLeathers(st) {
  if (!V || !V.dlg.open) return;
  const yarn = isCrochet(st.ltype), kind = yarn ? 'yarn' : 'leather', name = colourName(st.lcol);
  // the colours on offer are those of the chosen material: dyed leather, or yarn
  if (V.cols.dataset.key !== kind) {
    V.cols.dataset.key = kind;
    V.cols.innerHTML = paletteOf(st.ltype).map(([n, c]) => `<button style="background:${c}" aria-label="${n}" title="${n}" data-c="${c}"></button>`).join('');
  }
  for (const b of cards()) b.setAttribute('aria-pressed', b.dataset.v === st.ltype);
  for (const b of V.cols.children) b.setAttribute('aria-pressed', b.dataset.c === st.lcol);
  $('lsub').textContent = `In ${name === 'Custom' ? 'your colour' : name.toLowerCase()}${yarn ? ' yarn' : ''}, with ${yarn ? 'the leathers' : 'the crochet stitches'} in the nearest ${yarn ? 'leather' : 'yarn'} colour. Move across a sample to move the light, and choose one to use it on your bag.`;
  if (V.key !== kind + st.lcol) {
    V.key = kind + st.lcol;
    for (const b of cards()) {
      const c = b.firstElementChild, col = colourFor(b.dataset.v, st.lcol, yarn);
      b.children[1].innerHTML = edgeSVG(b.dataset.v, col);
      // a sample never drawn shows its plain shape until its turn; one being recoloured keeps its picture until then
      if (!c.dataset.drawn && fit(c)) blank(c, col);
    }
    turns();
  }
}
