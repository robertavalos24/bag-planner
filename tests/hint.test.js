import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WAIT, FADE, fadingHint } from '../src/hint.js';
import { FRAME_MOST, frameTime } from '../src/motion.js';

// the hint as the page carries it, and the view's frames at sixty a second
function stage() {
  const names = new Set();
  const el = { textContent: 'Drag a dot', hidden: false, classList: { add: (n) => names.add(n), remove: (n) => names.delete(n) } };
  const hint = fadingHint(el);
  const run = (seconds) => { for (let i = 0; i < Math.round(seconds * 60); i++) hint.tick(1 / 60); };
  return { el, hint, run, look: () => (el.hidden ? 'gone' : names.has('going') ? 'fading' : 'up') };
}

test('the hint stays up long enough to read, then fades and is gone, with nobody touching it', () => {
  const { hint, run, look } = stage();
  hint.say('Drag a dot'); // the words the page already carries
  run(WAIT - 0.1); assert.equal(look(), 'up');
  run(0.2); assert.equal(look(), 'fading');
  run(FADE - 0.2); assert.equal(look(), 'fading');
  run(0.2); assert.equal(look(), 'gone');
  assert.ok(WAIT >= 5 && WAIT <= 8, 'a few seconds: ' + WAIT);
});

test('once gone it stays gone for the same words, and new words bring it back for as long again', () => {
  const { el, hint, run, look } = stage();
  hint.say('Drag a dot'); run(WAIT + FADE + 0.1);
  hint.say('Drag a dot'); run(1); assert.equal(look(), 'gone');
  hint.say('Drag to look inside');
  assert.equal(el.textContent, 'Drag to look inside');
  assert.equal(look(), 'up');
  run(WAIT - 0.1); assert.equal(look(), 'up');
  run(FADE + 0.2); assert.equal(look(), 'gone');
});

test('new words while it fades bring it back at full strength, with the whole wait ahead of them', () => {
  const { hint, run, look } = stage();
  hint.say('Drag a dot'); run(WAIT + FADE / 2); assert.equal(look(), 'fading');
  hint.say('Drag the bag'); assert.equal(look(), 'up');
  run(WAIT - 0.1); assert.equal(look(), 'up');
});

test('a touch puts it away at once, and the time it had been up does not cut the next hint short', () => {
  const { hint, run, look } = stage();
  hint.say('Drag a dot'); run(WAIT - 1);
  hint.hide(); assert.equal(look(), 'gone');
  hint.say('Drag to look inside');
  run(WAIT - 0.1); assert.equal(look(), 'up');
  run(0.2); assert.equal(look(), 'fading');
  hint.hide(); assert.equal(look(), 'gone', 'a touch while it fades');
  hint.say('Drag the bag'); assert.equal(look(), 'up', 'and the hint after that is not left fading');
});

test('a slow first picture, or a page out of sight, hardly counts: the hint is up long enough once it can be seen', () => {
  const { hint, run, look } = stage();
  hint.say('Drag a dot');
  hint.tick(frameTime(4000, 0)); // four seconds until the bag shows, where there is no graphics chip
  hint.tick(frameTime(604000, 4000)); // ten minutes in a tab behind another
  run(WAIT - 2 * FRAME_MOST - 0.1); assert.equal(look(), 'up');
  run(0.2); assert.equal(look(), 'fading');
});

test('with nothing to say, it is not shown', () => {
  const { hint, run, look } = stage();
  hint.say(''); assert.equal(look(), 'gone');
  run(WAIT * 2); assert.equal(look(), 'gone');
});

test('the fade is as long in the style sheet as the count allows it, and coming back takes no time', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  const [, going] = css.match(/#hint\.going\{([^}]*)\}/) ?? [];
  assert.ok(going, 'the style sheet says how the hint goes');
  assert.match(going, /opacity:0/);
  assert.equal(Number(going.match(/transition:opacity (\.?\d+(?:\.\d+)?)s/)?.[1]), FADE);
  assert.doesNotMatch(css.match(/#hint\{([^}]*)\}/)[1], /transition/);
});
