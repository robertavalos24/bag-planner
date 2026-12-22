// Cleaning a design that comes from a saved file, the browser's storage or undo.
// Only settings the app knows are kept, numbers stay inside what the controls
// offer, and anything unusable falls back to a default.
import { DEFAULTS, STYLES, sliderFor, RANGES, CHOICES } from './data.js';

const SHAPE = ['W', 'H', 'D', 'T', 'R', 'TR', 'F', 'FR', 'L', 'S'];
const HEX = /^#[0-9a-f]{6}$/i;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

export function sanitize(input) {
  const src = input && typeof input === 'object' ? input : {};
  const get = (k) => (Object.prototype.hasOwnProperty.call(src, k) ? src[k] : undefined);
  const style = get('style');
  if (typeof style !== 'string' || !Object.prototype.hasOwnProperty.call(STYLES, style)) return { ...DEFAULTS };
  const preset = { ...DEFAULTS, ...STYLES[style] };
  const out = {};
  for (const k of Object.keys(DEFAULTS)) {
    const v = get(k);
    if (k === 'style') out[k] = style;
    else if (SHAPE.includes(k)) {
      const sl = sliderFor(k, style);
      // a size this style does not use keeps the style's own value
      out[k] = sl && isNum(v) ? clamp(v, sl.min, sl.max) : preset[k];
    } else if (RANGES[k]) out[k] = isNum(v) ? clamp(v, RANGES[k][0], RANGES[k][1]) : DEFAULTS[k];
    else if (CHOICES[k]) out[k] = CHOICES[k].includes(v) ? v : DEFAULTS[k];
    else if (k === 'lcol') out[k] = typeof v === 'string' && HEX.test(v) ? v : DEFAULTS[k];
    else if (k === 'edgeCol' || k === 'sidesC' || k === 'flapC' || k === 'strapC') out[k] = v === '' || (typeof v === 'string' && HEX.test(v)) ? v : DEFAULTS[k];
    else if (k === 'engrave') out[k] = typeof v === 'boolean' ? v : DEFAULTS[k];
    else out[k] = typeof v === typeof DEFAULTS[k] ? v : DEFAULTS[k];
  }
  return out;
}
