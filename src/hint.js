// The hint over the foot of the 3D picture. It shows when what it says changes, and goes at the first touch of the
// picture or, if nobody touches it, by itself: it stays up long enough to read, then fades (style.css, #hint.going).
// Its time is counted in the 3D view's own frames, where one long pause counts for a quarter second at most
// (motion.js), so a slow first picture, or a page in a tab behind another, does not use it up before it is seen.
export const WAIT = 6, FADE = 0.6; // seconds

export function fadingHint(el) {
  let said = null, up = 0;
  return {
    say(words) {
      if (words === said) return;
      said = el.textContent = words;
      el.hidden = !words;
      el.classList.remove('going');
      up = 0;
    },
    hide() { el.hidden = true; },
    tick(dt) {
      if (el.hidden) return;
      const was = up;
      up += dt;
      if (was < WAIT && up >= WAIT) el.classList.add('going');
      if (up >= WAIT + FADE) el.hidden = true;
    },
  };
}
