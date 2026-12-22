// Fixed data for the planner: bag styles, sliders, leathers and option lists.
// Lengths are in centimetres unless a name says mm.

export const STYLES = {
  tote: { W: 36, H: 32, D: 12, T: 0, R: 3, TR: 0, F: 0, L: 60, S: 2.5 },
  box: { W: 30, H: 20, D: 16, T: 0, R: 0, TR: 0, F: 0, L: 45, S: 2.5 },
  bucket: { W: 22, H: 28, D: 0, T: -15, R: 0, TR: 0, F: 0, L: 110, S: 2 },
  crossbody: { W: 24, H: 17, D: 7, T: 0, R: 3, TR: 0, F: 13, FR: 4, L: 120, S: 2.5 },
  tophandle: { W: 28, H: 22, D: 10, T: 18, R: 1.5, TR: 0, F: 9.5, FR: 4, L: 32, S: 1.5 },
  twohandle: { W: 30, H: 22, D: 16, T: 14, R: 1.5, TR: 0, F: 9, FR: 4, L: 38, S: 1.5 },
  pouch: { W: 25, H: 16, D: 0, T: 0, R: 3, TR: 0, F: 0, L: 0, S: 0 },
};
export const STYLE_NAMES = { tote: 'Tote', box: 'Box bag', bucket: 'Bucket', crossbody: 'Crossbody', tophandle: 'Top-handle flap', twohandle: 'Two-handle flap', pouch: 'Pouch' };
export const hasFlap = (style) => style === 'crossbody' || style === 'tophandle' || style === 'twohandle';
export const chainStyles = ['tote', 'box', 'crossbody', 'bucket'];

// Shape sliders. A slider applies to a style when it has no show() or show(style) is true.
export const SL = [
  { k: 'W', l: 'Width at base', min: 10, max: 60, st: 0.5, show: (s) => s !== 'bucket' },
  { k: 'W', l: 'Base diameter', min: 10, max: 45, st: 0.5, show: (s) => s === 'bucket' },
  { k: 'H', l: 'Height', min: 8, max: 50, st: 0.5 },
  { k: 'D', l: 'Depth (gusset)', min: 3, max: 25, st: 0.5, show: (s) => s !== 'bucket' && s !== 'pouch' },
  { k: 'T', l: 'Top taper', min: -30, max: 40, st: 1, pct: 1, tip: 'Positive narrows the top, negative flares it' },
  { k: 'R', l: 'Bottom corner radius', min: 0, max: 12, st: 0.5, show: (s) => s !== 'bucket', tip: 'On the box bag, rounded corners swap the separate sides and base for one gusset strip' },
  { k: 'TR', l: 'Top corner radius', min: 0, max: 20, st: 0.5, show: (s) => s !== 'bucket', tip: 'Rounds the top of the bag. Slide it all the way for a full curve; a flap bag can round as far as its flap is long' },
  { k: 'F', l: 'Flap length', min: 5, max: 30, st: 0.5, show: hasFlap },
  { k: 'FR', l: 'Flap corner radius', min: 0, max: 12, st: 0.5, show: hasFlap, tip: '0 for a square flap; large values give a curved, envelope-style edge' },
  { k: 'L', l: 'Strap length', min: 20, max: 150, st: 1, show: (s) => s !== 'pouch' && s !== 'tophandle' && s !== 'twohandle' },
  { k: 'L', l: 'Handle length', min: 20, max: 50, st: 0.5, show: (s) => s === 'tophandle' || s === 'twohandle' },
  { k: 'S', l: 'Strap width', min: 1, max: 6, st: 0.25, show: (s) => s !== 'pouch' },
];
export const sliderFor = (k, style) => SL.find((s) => s.k === k && (!s.show || s.show(style)));

// Each leather: how it looks (rough: 0 glassy to 1 matte, clear: clear-coat gloss), its usual thickness in mm,
// extra to buy for waste (waste), whether it needs stiffener (stiff), how much a panel in it bows (puff, a fraction
// of the panel's smaller side), and for exotics the size of one skin in cm (skin). The grain repeats every
// tile cm (10 unless given); centred grains are laid out from the middle of each panel, as a belly is.
export const LT = {
  pebbled: { n: 'Pebbled calfskin', look: 'Soft, matte, irregular raised grain', thick: 1.6, rough: 0.78, clear: 0, waste: 1.25, stiff: true, puff: 0.018, edges: 'Paint the edges',
    feel: 'Supple and scratch-hiding. Relaxes a little with use, so the bag softens at the sides.',
    tips: ['Back the front, back + flap and gusset with 0.8 mm stiffener for a crisp shape.', 'Edges sand and burnish poorly on chrome-tanned grain: use edge paint in two or three coats.', 'Mark on the flesh side; the grain hides most scratches.'] },
  fine: { n: 'Fine-grain embossed calfskin', look: 'Tight cross-hatched emboss, light sheen', thick: 1.4, rough: 0.48, clear: 0.25, waste: 1.2, stiff: false, puff: 0.01, edges: 'Paint the edges',
    feel: 'Stiff, light and holds sharp corners and straight lines without stiffener. Very scratch resistant.',
    tips: ['Holds its own shape: stiffener is optional, only on bags over 32 cm.', 'Shows every misplaced hole, so punch with a guide and a fresh iron.', 'Edge paint gives the cleanest finish.'] },
  tumbled: { n: 'Tumbled bull calf', look: 'Large, flat, slouchy pebble', thick: 1.8, rough: 0.82, clear: 0, waste: 1.3, stiff: true, puff: 0.03, edges: 'Paint the edges',
    feel: 'Heavier and softer than pebbled calf. The bag will slump a little unless it is reinforced.',
    tips: ['Use 1 mm stiffener in the body and 0.5 mm in the flap.', 'Grain varies across the hide: cut front and flap from the same area so they match.', 'Skive the fold lines to half thickness.'] },
  box: { n: 'Box calf', look: 'Smooth, glazed, high shine', thick: 1.2, rough: 0.16, clear: 0.9, waste: 1.35, stiff: true, puff: 0.008, edges: 'Paint the edges',
    feel: 'Classic polished leather that deepens to a patina. Shows scratches and water spots.',
    tips: ['Never mark the grain side: transfer every line from the flesh side.', 'Keep glue off the shiny face; mask with tape while gluing edges.', 'Use 0.8 mm stiffener so the panels stay glassy-flat. Buy extra to work around marks.'] },
  vegtan: { n: 'Smooth vegetable-tanned', look: 'Satin finish, darkens to a patina', thick: 2.0, rough: 0.5, clear: 0.15, waste: 1.25, stiff: false, puff: 0.01, edges: 'Edges burnish',
    feel: 'Firm and structured on its own; the colour deepens in sunlight and with handling.',
    tips: ['Edges sand, dye and burnish beautifully: no edge paint needed.', 'Takes a blind deboss or foil stamp best of any leather: dampen it first.', 'Water-marks easily; condition after assembly.'] },
  croc: { n: 'Croc-embossed calfskin', look: 'Embossed belly-scale pattern, glossy', thick: 1.4, rough: 0.3, clear: 0.6, waste: 1.45, stiff: true, puff: 0.01, edges: 'Paint the edges',
    feel: 'Dramatic exotic look on calfskin. The emboss flattens if it is ironed or pressed hard.',
    tips: ['Line up the scale columns down the front and the flap. Cut the front first, then match the flap to it.', 'Allow about 45% extra leather to match the scales.', 'Glue with a roller, not a press, so the emboss is not crushed.'] },
  ostrich: { n: 'Ostrich-embossed calfskin', look: 'Raised quill bumps on fine grain', thick: 1.4, rough: 0.55, clear: 0.1, waste: 1.4, stiff: true, puff: 0.015, edges: 'Paint the edges',
    feel: 'Textured and forgiving, with a quill pattern that hides wear.',
    tips: ['Centre the densest quill area on the front panel and flap.', 'Holes that land on a quill look uneven: shift the iron by half a tooth if needed.', 'Back with 0.8 mm stiffener.'] },
  suede: { n: 'Suede', look: 'Velvety, matte nap', thick: 1.2, rough: 1, clear: 0, waste: 1.3, stiff: true, puff: 0.028, edges: 'Bind or turn the edges',
    feel: 'Soft and rich, but marks and stains easily and has no structure of its own.',
    tips: ['Needs stiffener everywhere and smooth-leather edge binding or turned edges.', 'Brush the nap one way on every piece and cut all pieces in the same direction.', 'Use a seam allowance of 6 to 8 mm and turned seams rather than painted edges.'] },
  python: { n: 'Python', look: 'Overlapping diamond scales that keep their natural markings', thick: 1.0, rough: 0.45, clear: 0.35, waste: 1.5, stiff: true, puff: 0.012, edges: 'Paint the edges', exotic: true, skin: { w: 35, l: 300 },
    feel: 'Thin, supple and light, with scales that lift slightly where it bends. Bought backed, it cuts and stitches like a fine calfskin.',
    tips: ['Cut every piece with the scales pointing down the bag, so they lie flat and do not catch.', 'Buy it backed (laminated) to about 1 mm; bare python is about 0.5 mm, stretches, and tears at the holes.', 'Skins are long and narrow, about 30 to 40 cm at the widest: lay the front and flap across the widest part, and the gusset and handles along the length.', 'Brush the scales flat towards the tail before gluing, and seal any lifted tips with a thin coat of finish.'] },
  lizard: { n: 'Lizard', look: 'Tiny, even, tile-like scales, glazed', thick: 1.0, rough: 0.35, clear: 0.55, waste: 1.6, stiff: true, puff: 0.01, edges: 'Paint the edges', exotic: true, skin: { w: 22, l: 50 },
    feel: 'Small, even scales with a glazed shine. Skins are small, so it suits small bags, flaps, handles and trim.',
    tips: ['A skin is only about 20 to 25 cm across the belly: check the fit list below, or use lizard for the flap, handles and trim.', 'Bare lizard is about 0.5 mm thick: have it backed to about 1 mm before cutting.', 'Line the scale rows up level across the front, flap and gusset.', 'Use a fine iron (2.7 or 3 mm) and a thin thread; big holes split the small scales.'] },
  stingray: { n: 'Stingray (shagreen)', look: 'Tightly packed glassy beads', thick: 1.2, rough: 0.25, clear: 0.75, waste: 1.7, stiff: false, puff: 0.005, edges: 'Bind or turn the edges', exotic: true, skin: { w: 20, l: 25 },
    feel: 'As hard as glass on the surface and nearly impossible to scratch or tear. It will not fold or bend tightly.',
    tips: ['Pricking irons will not go through the beads: drill the holes with a 1 to 1.2 mm bit, or grind the beads flat along the stitch line first.', 'Cut it with a fine saw blade, a rotary tool or heavy shears, not a knife, and wear a mask: the dust is sharp.', 'The cut edge cannot be burnished: fold a thin leather binding over it, or turn the edges.', 'One skin gives a panel about 20 × 25 cm. Centre the white pearl on the flap or front, or cut around it.'] },
  gator: { n: 'Alligator', look: 'Rectangular belly scales, largest in the middle', thick: 1.2, rough: 0.25, clear: 0.85, waste: 1.8, stiff: true, puff: 0.008, edges: 'Paint the edges', exotic: true, tile: 36, centred: true, skin: { w: 38, l: 90 },
    feel: 'The classic exotic: firm, glossy belly scales that soften slowly with use. Sold by the skin and priced by its width across the belly.',
    tips: ['Centre the widest belly scales down the front and the flap; cut the gusset and handles from the sides and tail.', 'Skins are sold by their width across the belly in centimetres: a 35 to 40 cm skin makes the front of a 28 cm bag.', 'Glazed alligator cracks if it is creased or heated: glue with a thin roller coat and clamp with felt, never an iron.', 'Punch between the scale ridges where you can, with a 3.38 or 3.85 mm iron; holes through a ridge look uneven.'] },
};
// Crochet in T-shirt yarn, Hook & Chain's own craft: a part of the bag can be worked in one of these stitches
// instead of being cut from leather. thick is the fabric's thickness in mm, gauge its stitches and rows to 10 cm,
// yarn the metres of yarn 100 cm² of it takes and hook the hook size in mm, all for a medium T-shirt yarn (a strip
// about 8 mm wide). They are starting points: yarn varies from cone to cone, so the pattern asks for a swatch.
export const CR = {
  rib: { n: 'Braided rib crochet', look: 'Upright braided ribs with deep grooves between them', crochet: true, thick: 8, rough: 0.94, clear: 0, puff: 0.03, tile: 11, gauge: [9, 8], yarn: 10, hook: 9,
    feel: 'The chunky, structured Hook & Chain texture. Firm enough to stand up on its own, and very hard-wearing.',
    tips: ['The ribs run up the bag: before joining a panel, check they stand upright and count the same on the front and the back.', 'Rib fabric pulls in as it grows. Measure your swatch laid flat and stretched to its working width, and block each panel to the drawn outline.', 'It is about 8 mm thick and takes roughly a third more yarn than single crochet, so buy the extra cone.', 'No stiffener is needed. A fabric lining stops the yarn stretching when the bag is loaded.'] },
  single: { n: 'Single crochet', look: 'Tight, even rows of small knots', crochet: true, thick: 6, rough: 0.94, clear: 0, puff: 0.035, tile: 10, gauge: [8, 9], yarn: 7.5, hook: 9,
    feel: 'The plain, dense stitch most crochet bags are made in. Flat, quick to work and easy to shape.',
    tips: ['Keep the tension tight: a firm fabric holds the shape of the bag and hides the lining.', 'Turn with one chain at the end of each row, or work in the round for a tube with no side seams.', 'To follow a curved or tapered outline, increase or decrease one stitch at each end of a row.', 'Weave every tail back through at least five stitches; T-shirt yarn is springy and works loose from a short tail.'] },
  bobble: { n: 'Bobble stitch', look: 'Rows of plump bobbles on a single-crochet ground', crochet: true, thick: 7, rough: 0.94, clear: 0, puff: 0.035, tile: 10, gauge: [8, 8], yarn: 11, hook: 9,
    feel: 'Playful and very textured. The bobbles stand about a centimetre proud of the fabric.',
    tips: ['Work the bobbles on wrong-side rows, so they pop out on the right side.', 'Place a bobble on every second stitch of every second row, and shift each bobble row along by one stitch so they sit between the ones below.', 'Bobbles take about half as much yarn again as plain single crochet.', 'Keep bobbles a full stitch in from any edge that will be sewn to leather, so the edge lies flat.'] },
};
// every material a part can be made of: the leathers, then the crochet stitches
export const MAT = { ...LT, ...CR };
export const isCrochet = (k) => !!(MAT[k] && MAT[k].crochet);
// how many cm the grain (or the stitch pattern) takes to repeat
export const tileOf = (k) => MAT[k].tile || 10;
// T-shirt yarn is sold by the cone
export const CONE_M = 120;
// What a crochet stitch is like to work, in a few words, for its sample.
export function crochetFacts(k) {
  const c = CR[k];
  return { yarn: 'T-shirt yarn', hook: `${c.hook} mm hook`, gauge: `${c.gauge[0]} stitches × ${c.gauge[1]} rows to 10 cm`, thick: `About ${c.thick} mm thick`, use: `About ${c.yarn} m of yarn per 100 cm²` };
}
// What a leather is like to look at and to work, in a few words, for the leather samples.
export function leatherFacts(k) {
  const t = LT[k];
  const finish = k === 'suede' ? 'Velvet nap, no shine' : t.clear >= 0.8 ? 'High gloss' : t.rough < 0.4 ? 'Glossy' : t.rough < 0.7 ? 'Satin' : 'Matte';
  const oz = (THICK.find(([mm]) => mm === t.thick) || [])[1];
  const f = {
    finish,
    shape: t.stiff ? 'Needs stiffener' : 'Holds its shape',
    edges: t.edges,
    thick: `${t.thick.toFixed(1)} mm${oz ? ` (${oz} oz)` : ''}`,
    extra: `Buy ${Math.round((t.waste - 1) * 100)}% extra`,
  };
  // exotics come as whole skins, priced by the skin
  if (t.skin) f.skin = `Sold by the skin, about ${t.skin.w} × ${t.skin.l} cm`;
  return f;
}
// The parts of a bag that can have their own leather. '' in a part's setting means "the same as the body".
export const PARTS = ['body', 'sides', 'flap', 'strap'];
export function partName(part, style) {
  if (part === 'sides') return style === 'bucket' ? 'Base' : style === 'box' ? 'Sides & base' : 'Gusset';
  return { body: 'Body', flap: 'Back & flap', strap: style === 'tophandle' || style === 'twohandle' || style === 'tote' || style === 'box' ? 'Handles' : 'Strap' }[part];
}
// which parts this design has: a pouch has no gusset or strap, only flap styles have a flap, and a plain chain has no leather strap
export function partsFor(st) {
  const flap = st.style === 'crossbody' || st.style === 'tophandle' || st.style === 'twohandle';
  const chain = st.chain === 'chain' && chainStyles.includes(st.style);
  return PARTS.filter((p) => p === 'body' || (p === 'sides' && st.style !== 'pouch') || (p === 'flap' && flap) || (p === 'strap' && st.style !== 'pouch' && !chain));
}
// the leather and colour of one part
export function leatherOf(st, part) {
  if (part === 'body' || !PARTS.includes(part)) return { t: st.ltype, c: st.lcol };
  return { t: st[part + 'T'] || st.ltype, c: st[part + 'C'] || st.lcol };
}
// how thick one part is, in mm: the design's leather thickness, or the crochet fabric's own
export const thickOf = (st, part) => { const m = MAT[leatherOf(st, part).t]; return m.crochet ? m.thick : st.thick; };
// true when any part this design has differs from the body
export function isMixed(st) {
  return partsFor(st).some((p) => { const l = leatherOf(st, p); return l.t !== st.ltype || l.c !== st.lcol; });
}
// Ready-made ideas, for the lookbook: each sets the body and any parts it names, and is pictured on one style.
// kind 'leather' mixes leathers; kind 'crochet' mixes leather with crochet.
export const MIXES = [
  { n: 'Classic two-tone', kind: 'leather', style: 'tophandle', d: 'Gold tan body, black gusset and handles', body: ['pebbled', '#a8692e'], sides: ['pebbled', '#1f1d1d'], strap: ['box', '#1f1d1d'] },
  { n: 'Croc flap', kind: 'leather', style: 'tophandle', d: 'Black pebbled body with a glossy croc flap', body: ['pebbled', '#1f1d1d'], flap: ['croc', '#1f1d1d'] },
  { n: 'Heritage', kind: 'leather', style: 'tote', d: 'Natural veg-tan with chestnut trim', body: ['vegtan', '#d9b48a'], sides: ['vegtan', '#7a4320'], strap: ['vegtan', '#7a4320'] },
  { n: 'Soft suede', kind: 'leather', style: 'bucket', d: 'Taupe suede on a smooth chestnut base, with a chestnut strap', body: ['suede', '#8b7d6b'], sides: ['fine', '#7a4320'], strap: ['fine', '#7a4320'] },
  { n: 'Colour block', kind: 'leather', style: 'twohandle', d: 'Navy body, chalk gusset, oxblood flap and handles', body: ['fine', '#22304a'], sides: ['fine', '#e6ded0'], flap: ['fine', '#5e1b1e'], strap: ['fine', '#5e1b1e'] },
  { n: 'Python flap', kind: 'leather', style: 'crossbody', d: 'Black box calf with a natural python flap', body: ['box', '#1f1d1d'], flap: ['python', '#d9b48a'] },
  { n: 'Tone on tone', kind: 'leather', style: 'tophandle', d: 'Oxblood in three textures: pebbled body, croc flap, glazed handles', body: ['pebbled', '#5e1b1e'], flap: ['croc', '#5e1b1e'], strap: ['box', '#5e1b1e'] },
  { n: 'Alligator trim', kind: 'leather', style: 'twohandle', d: 'Chalk calfskin with a chestnut alligator flap and handles', body: ['fine', '#e6ded0'], flap: ['gator', '#7a4320'], strap: ['gator', '#7a4320'] },
  { n: 'Forest and natural', kind: 'leather', style: 'box', d: 'Forest green panels in a natural veg-tan frame', body: ['fine', '#2f5a3c'], sides: ['vegtan', '#d9b48a'], strap: ['vegtan', '#d9b48a'] },
  { n: 'Lizard handles', kind: 'leather', style: 'tophandle', d: 'Taupe pebbled calf with glazed chestnut lizard handles', body: ['pebbled', '#8b7d6b'], strap: ['lizard', '#7a4320'] },
  { n: 'Ostrich flap', kind: 'leather', style: 'crossbody', d: 'Navy calf under a gold tan ostrich flap and strap', body: ['fine', '#22304a'], flap: ['ostrich', '#a8692e'], strap: ['ostrich', '#a8692e'] },
  { n: 'Pop gusset', kind: 'leather', style: 'tote', d: 'A black tote with an orange gusset that shows as it moves', body: ['pebbled', '#1f1d1d'], sides: ['fine', '#d4601f'] },
  { n: 'Signature rib tote', kind: 'crochet', style: 'tote', d: 'Beige braided-rib crochet with chestnut leather handles', body: ['rib', '#d8c7b5'], strap: ['vegtan', '#7a4320'] },
  { n: 'Leather-base bucket', kind: 'crochet', style: 'bucket', d: 'Coffee single crochet on a natural leather base, with a leather strap', body: ['single', '#4a2e18'], sides: ['vegtan', '#d9b48a'], strap: ['vegtan', '#d9b48a'] },
  { n: 'Framed crochet', kind: 'crochet', style: 'box', d: 'White rib panels in a black leather frame, with leather handles', body: ['rib', '#faf9f6'], sides: ['fine', '#1f1d1d'], strap: ['fine', '#1f1d1d'] },
  { n: 'Leather flap', kind: 'crochet', style: 'crossbody', d: 'Denim blue crochet front and gusset; chestnut leather back, flap and strap', body: ['single', '#4b6b94'], flap: ['pebbled', '#7a4320'], strap: ['pebbled', '#7a4320'] },
  { n: 'Crochet flap', kind: 'crochet', style: 'tophandle', d: 'Black box calf under a beige braided-rib back and flap', body: ['box', '#1f1d1d'], flap: ['rib', '#d8c7b5'] },
  { n: 'Wrapped handles', kind: 'crochet', style: 'tote', d: 'A gold tan leather tote with navy crochet handles', body: ['pebbled', '#a8692e'], strap: ['single', '#1e293b'] },
  { n: 'Python and crochet', kind: 'crochet', style: 'crossbody', d: 'White rib crochet under a natural python flap, on a chestnut strap', body: ['rib', '#faf9f6'], flap: ['python', '#d9b48a'], strap: ['vegtan', '#7a4320'] },
  { n: 'Peacock doctor bag', kind: 'crochet', style: 'twohandle', d: 'Greenish-blue rib crochet with a black leather back, flap and handles', body: ['rib', '#2a6b70'], flap: ['pebbled', '#1f1d1d'], strap: ['box', '#1f1d1d'] },
  { n: 'Bobble tote', kind: 'crochet', style: 'tote', d: 'Golden yellow bobbles with chestnut leather handles', body: ['bobble', '#d97706'], strap: ['tumbled', '#7a4320'] },
];
export const LCOL = [['Gold tan', '#a8692e'], ['Chestnut', '#7a4320'], ['Black', '#1f1d1d'], ['Taupe', '#8b7d6b'], ['Chalk', '#e6ded0'], ['Orange', '#d4601f'], ['Oxblood', '#5e1b1e'], ['Forest', '#2f5a3c'], ['Navy', '#22304a'], ['Natural', '#d9b48a']];
// T-shirt yarn colours, as Hook & Chain names them
export const YCOL = [['Beige', '#d8c7b5'], ['White', '#faf9f6'], ['Gray', '#6b7280'], ['Black', '#1c1917'], ['Coffee', '#4a2e18'], ['Brown', '#5c4033'], ['Golden yellow', '#d97706'], ['Yellow', '#facc15'], ['Red', '#b91c1c'], ['Burgundy', '#7f1d1d'], ['Rose red', '#c02663'], ['Light pink', '#f3aec6'], ['Purple', '#582c6d'], ['Navy blue', '#1e293b'], ['Denim blue', '#4b6b94'], ['Sky blue', '#7ba7bc'], ['Greenish-blue', '#2a6b70'], ['Dark green', '#1d3d2b'], ['Pore green', '#4d7c50']];
// the colours a material comes in: dyed leather, or yarn
export const paletteOf = (k) => (isCrochet(k) ? YCOL : LCOL);
// the colour of a palette nearest to hex (by eye, roughly: green counts most, blue least)
export function nearestColour(pal, hex) {
  const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const [r, g, b] = rgb(hex);
  let best = pal[0][1], bd = Infinity;
  for (const [, c] of pal) {
    const [R, G, B] = rgb(c), d = 3 * (R - r) ** 2 + 6 * (G - g) ** 2 + (B - b) ** 2;
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}
// a colour's name, whichever palette it comes from
export const colourName = (c) => ([...LCOL, ...YCOL].find((x) => x[1].toLowerCase() === String(c).toLowerCase()) || ['Custom'])[0];
export const EDGE = [['Match the leather', ''], ['Black', '#1b1918'], ['Oxblood', '#5a1418'], ['Tan', '#a8662f'], ['Cream', '#eadfc8'], ['Navy', '#1e2a44'], ['Red', '#b3202a']];
// leather thickness in mm, with its weight in ounces
export const THICK = [[1.0, '2.5'], [1.2, '3'], [1.4, '3.5'], [1.6, '4'], [1.8, '4.5'], [2.0, '5'], [2.4, '6'], [2.8, '7'], [3.2, '8']];
export const PITCH = [2.7, 3.0, 3.38, 3.85, 4.0, 6.0]; // pricking iron spacing, mm
export const QUILTS = [0, 3, 4, 5, 6.5, 8]; // diamond size, cm; 0 = no quilting
export const LINING = {
  none: { n: 'None (unlined)' },
  pigskin: { n: 'Pigskin lining, 0.6 mm', hide: true },
  canvas: { n: 'Cotton canvas', fabric: true },
  microsuede: { n: 'Microsuede', fabric: true },
};
export const SEAM_TIPS = {
  edge: 'Panels are cut to finished size and stitched through, with flush edges that are painted or burnished.',
  welted: 'A narrow leather strip sits in each panel-to-gusset seam for a raised, harder-wearing edge. Welt strips are added to the cut list.',
  turned: 'Sewn inside out with a seam allowance, then turned right side out, so no stitching shows. Best for soft leathers and suede.',
};
export const LNAME = { serif: 'Classic serif', script: 'Script', block: 'Block', mono: 'Interlocked HC', badge: 'Round badge', word: 'Wordmark' };

// Ranges of the other number controls: [min, max, step]. Lengths in mm.
export const RANGES = { edge: [2.5, 7, 0.5], sa: [0, 15, 1], logoSize: [1.5, 12, 0.5], punch: [2, 15, 1] };

// Allowed values of each choice.
export const CHOICES = {
  units: ['cm', 'in'],
  ltype: Object.keys(MAT),
  sidesT: ['', ...Object.keys(MAT)],
  flapT: ['', ...Object.keys(MAT)],
  strapT: ['', ...Object.keys(MAT)],
  logo: ['none', ...Object.keys(LNAME)],
  finish: ['deboss', 'foil', 'plate'],
  logoPos: ['auto', 'front', 'flap', 'corner', 'back'],
  clasp: ['none', 'turnlock', 'snap'],
  charm: ['none', 'disc', 'tag'],
  chain: ['leather', 'chain', 'woven'],
  hwFinish: ['gold', 'silver', 'gunmetal', 'rose'],
  seamType: Object.keys(SEAM_TIPS),
  lining: Object.keys(LINING),
  pocket: ['none', 'slip', 'zip'],
  ends: ['square', 'rounded', 'round'],
  thick: THICK.map(([t]) => t),
  pitch: PITCH,
  quilt: QUILTS,
};

export const DEFAULTS = {
  style: 'tophandle', units: 'cm', ...STYLES.tophandle, lcol: '#a8692e', ltype: 'pebbled', thick: 1.6, pitch: 3.85, quilt: 0,
  chain: 'leather', clasp: 'none', edgeCol: '', logo: 'none', hwFinish: 'gold', charm: 'none', engrave: true, finish: 'foil',
  logoPos: 'auto', logoSize: 4.5, edge: 4, sa: 0, seamType: 'edge', lining: 'none', pocket: 'none', FR: 4, ends: 'square', punch: 5,
  sidesT: '', sidesC: '', flapT: '', flapC: '', strapT: '', strapC: '',
};
