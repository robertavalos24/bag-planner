// Construction checks. All lengths are in centimetres.
//
// fitChecks catches hardware and details that do not fit the panel they sit on.
// (Seams need no check of their own: the pattern engine punches both sides of
// every seam from the same stitch line, so their holes always match.)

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
        ? `The flap is ${g.F.toFixed(1)} cm; a twist-lock's slotted plate needs at least ${need} cm of flap to sit inside the stitch line.`
        : g.H - g.F < 3
          ? `The flap covers almost all of the front, so there is no room below it for the lock. Shorten the flap to ${(g.H - 3).toFixed(1)} cm or less.`
          : `Fits: ${g.F.toFixed(1)} cm of flap for the slotted plate and ${(g.H - g.F).toFixed(1)} cm of front below it for the lock.`,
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
