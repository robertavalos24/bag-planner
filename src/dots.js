// The shape dots of the 3D picture: their size, which one a pointer catches, and how far the top corner's two dots
// stand apart. Plain numbers, so it is tested on its own.

// A dot's size, in cm. It goes by the bag, and where the picture is narrow (a phone) it is half as large again:
// there the picture is about half the size, and a dot seven pixels across is no target for a finger.
export const dotRad = (W, H, narrow) => Math.max(0.42, Math.max(W, H) * 0.017) * (narrow ? 1.45 : 1);

// A dot is caught this many of its own sizes around its middle, and a finger at least this many pixels around it
// (half of the 44 pixels a finger needs), however small the dot is drawn.
export const CATCH = 2.6;
export const FINGER = 22;

// The top corner carries two dots: the taper's, on the corner, and the rounding's, outside it on the diagonal. This
// is how far outside, in cm, while the top is still square: six dot sizes, so the two catch areas do not meet.
export const topDotOut = (rad) => rad * 6;

// The top corner's rounding dot: `out` cm outside the middle of the corner's curve, on the corner's diagonal, so it
// keeps its distance from the curve as the corner rounds. (cx, cy): the square corner. Gives where the dot sits,
// which way its arrow points (into the corner), and the radius that a place it is dragged to stands for.
const D2 = Math.SQRT1_2, BOW = Math.SQRT2 - 1;
export const cornerDot = (cx, cy, radius, out) => {
  const o = out - radius * BOW;
  return { x: cx + o * D2, y: cy + o * D2, ax: -D2, ay: -D2, radiusAt: (x, y) => (((cx - x) + (cy - y)) * D2 + out) / BOW };
};

// How high on the bag's side the width's dot stands, in cm. The base corner's rounding dot is on the base, where the
// curve begins, and the taper's dot at the side's head (spring): the width's dot keeps `out` clear of both, and stands
// above the base corner's curve (R) where the side is long enough.
export const sideDotY = (R, out, spring) => Math.max(0, Math.min(Math.max(R, out), spring - out));

// The dot a pointer has caught: the nearest on screen whose reach it is in, or -1. dots: [{x, y, r}] in pixels, r the
// reach of the dot's own catch area; least: the least reach to allow (FINGER for a finger, 0 for a mouse).
export const nearestDot = (dots, x, y, least = 0) => {
  let best = -1, far = Infinity;
  dots.forEach((d, i) => {
    const away = Math.hypot(d.x - x, d.y - y);
    if (away <= Math.max(d.r, least) && away < far) { far = away; best = i; }
  });
  return best;
};
