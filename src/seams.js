// Construction checks. All lengths are in centimetres.
//
// seamChecks compares the two stitch lines that meet in each seam. The curved
// panel's stitch line runs inside the edge, so around a rounded corner it is
// shorter than the gusset or wall it joins. If both sides are punched at the
// same pitch the hole counts drift apart, and the seam will not close cleanly.
//
// fitChecks catches hardware and details that do not fit the panel they sit on.

const openHoles = (len, pitch) => Math.max(2, Math.round(len / pitch) + 1);
const loopHoles = (len, pitch) => Math.max(3, Math.round(len / pitch));

function compare(name, a, b, pitch, closed) {
  const count = closed ? loopHoles : openHoles;
  a.holes = count(a.len, pitch);
  b.holes = count(b.len, pitch);
  const diff = b.holes - a.holes;
  const spacing = b.len / (closed ? a.holes : a.holes - 1);
  return {
    name,
    a,
    b,
    diff,
    ok: diff === 0,
    spacingMm: +(spacing * 10).toFixed(2),
    advice: diff === 0 ? '' :
      `Punch the ${a.label.toLowerCase()} first (${a.holes} holes), then space the ${b.label.toLowerCase()} holes ${(spacing * 10).toFixed(2)} mm apart, or ease ${Math.abs(diff)} hole${Math.abs(diff) > 1 ? 's' : ''} out of the straight runs.`,
  };
}

// g: the design geometry from geo(); edge: stitch line from edge;
// frontStitch: length of the front panel's inset U-shaped stitch line, top to top.
export function seamChecks(g, { edge, pitch, frontStitch }) {
  const e = edge;
  const checks = [];
  if (g.s === 'bucket') {
    const R1 = g.W / 2, R2 = g.Wt / 2;
    const wallRadius = R1 + (R2 - R1) * e / g.H; // wall radius at the stitch height
    checks.push(compare('Base ↔ side wall',
      { label: 'Base', len: 2 * Math.PI * (R1 - e) },
      { label: 'Wall', len: 2 * Math.PI * wallRadius }, pitch, true));
  } else if (g.s === 'pouch') {
    const run = frontStitch - 2 * e;
    checks.push(compare('Front ↔ back', { label: 'Front', len: run }, { label: 'Back', len: run }, pitch, false));
  } else if (g.s === 'box') {
    checks.push(compare('Front and back ↔ sides + base',
      { label: 'Front', len: frontStitch - 2 * e },
      { label: 'Sides and base', len: 2 * (g.sideLen - 2 * e) + (g.W - 2 * e) }, pitch, false));
  } else {
    // the gusset's stitch line follows the outside of the profile
    checks.push(compare('Front and back ↔ gusset',
      { label: 'Front', len: frontStitch - 2 * e },
      { label: 'Gusset', len: g.U - 2 * e }, pitch, false));
  }
  return checks;
}

const D_RINGS = [10, 13, 16, 19, 20, 25, 32, 38, 40, 50]; // common inside widths, mm
export const dRingFor = (strapCm) => D_RINGS.find((d) => d >= strapCm * 10) ?? Math.ceil(strapCm * 10);

// opts: { edge, clasp, hasFlap, logo: {w} | null, strapW, hasStrap }
export function fitChecks(g, opts) {
  const out = [];
  const e = opts.edge;
  if (opts.hasFlap && opts.clasp === 'turnlock') {
    const need = 6;
    out.push({
      name: 'Twist-lock on the flap',
      ok: g.F >= need && g.H - g.F >= 3,
      detail: g.F < need
        ? `The flap is ${g.F.toFixed(1)} cm; a twist-lock ring needs at least ${need} cm of flap to sit inside the stitch line.`
        : g.H - g.F < 3
          ? `The flap covers almost all of the front, so there is no room below it for the clasp plate. Shorten the flap to ${(g.H - 3).toFixed(1)} cm or less.`
          : `Fits: ${g.F.toFixed(1)} cm of flap for the ring and ${(g.H - g.F).toFixed(1)} cm of front below it for the plate.`,
    });
  }
  if (opts.hasFlap && opts.clasp === 'snap') {
    out.push({
      name: 'Magnetic snap on the flap',
      ok: g.F >= 3.5,
      detail: g.F >= 3.5 ? 'Fits, with room to back the snap with a leather washer.' : `The flap is ${g.F.toFixed(1)} cm; a snap needs about 3.5 cm.`,
    });
  }
  if (opts.logo) {
    const room = g.Wt - 2 * e - 1;
    out.push({
      name: 'Logo inside the stitch line',
      ok: opts.logo.w <= room,
      detail: opts.logo.w <= room
        ? `Fits, ${(room - opts.logo.w).toFixed(1)} cm to spare across the panel.`
        : `The logo is ${opts.logo.w.toFixed(1)} cm wide but only ${room.toFixed(1)} cm fits between the stitch lines. Make it smaller.`,
    });
  }
  if (opts.hasStrap) {
    const twoRows = 2 * e + 0.3;
    out.push({
      name: 'Stitch rows on the strap',
      ok: opts.strapW >= twoRows,
      detail: opts.strapW >= twoRows
        ? `Room for a stitch row down each side, ${((opts.strapW - 2 * e) * 10).toFixed(1)} mm apart.`
        : `The strap is too narrow for two rows ${(e * 10).toFixed(1)} mm in from each edge. Widen it to ${twoRows.toFixed(1)} cm, move the stitch line in, or roll the strap around cord.`,
    });
  }
  return out;
}
