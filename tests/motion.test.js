// The pace of the 3D picture's moves (src/motion.js), and that the planner's loop keeps to it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FRAME_MOST, frameTime, EASE, easeShare } from '../src/motion.js';

const src = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} is not ${b}`);

// The bag opening (1.15 s) and the view turning (0.9 s) are measured in time, not in frames. A frame used to count
// for a twentieth of a second at most, so below twenty frames a second every move ran slow: drawn without a graphics
// card (five frames a second), the bag took five seconds to open.
test('a slow frame counts for its real length, up to a quarter of a second', () => {
  near(frameTime(1016.7, 1000), 0.0167);
  near(frameTime(1200, 1000), 0.2);
  assert.equal(FRAME_MOST, 0.25);
  assert.equal(frameTime(1250, 1000), 0.25);
  assert.equal(frameTime(61000, 1000), 0.25, 'a minute away counts for a quarter second, not for the whole move');
  assert.equal(frameTime(990, 1000), 0, 'never backwards');
  // at five frames a second the bag still opens in its 1.15 s: six frames, where it took twenty-three
  assert.equal(Math.ceil(1.15 / frameTime(200, 0)), 6);
  assert.equal(Math.ceil(1.15 / 0.05), 23);
});

test('the loop measures its moves with that time', () => {
  assert.match(src, /import \{ frameTime[^}]*\} from '\.\/motion\.js';/);
  assert.match(src, /const dt=frameTime\(now,then\);then=now;/);
  assert.match(src, /step=calm\(\)\?1:dt\/1\.15/);
  assert.match(src, /f\.u=Math\.min\(1,f\.u\+\(calm\(\)\?1:dt\/0\.9\)\)/);
});

// A turn by hand eases to rest by a share of what is left at every frame. The same share at every frame made the
// easing as long as the frames: 190 frames to rest is three seconds at sixty a second and forty seconds at five,
// and all that while the bag trailed the hand.
test('a turn by hand eases to rest in the same time whatever the pace of the frames', () => {
  assert.equal(EASE, 0.05);
  near(easeShare(1 / 60), 0.05);
  // what is left of a turn after a fifth of a second is the same in one frame, two, or twelve
  const left = (frames, dt) => Math.pow(1 - easeShare(dt), frames);
  near(left(1, 0.2), left(2, 0.1));
  near(left(1, 0.2), left(12, 1 / 60));
  near(left(1, 0.2), Math.pow(0.95, 12));
  // a faster screen keeps the controls' own twentieth a frame: nothing changes there
  assert.equal(easeShare(1 / 120), 0.05);
  assert.equal(easeShare(0), 0.05);
  // the longest frame takes a little over half, never all: the turn still eases
  near(easeShare(FRAME_MOST), 1 - Math.pow(0.95, 15));
  assert.ok(easeShare(FRAME_MOST) < 0.6);
  // to within a thousandth of a turn: 135 frames at sixty a second, 12 at five: about two and a quarter seconds each
  const frames = (dt) => Math.ceil(Math.log(0.001) / Math.log(1 - easeShare(dt)));
  assert.equal(frames(1 / 60), 135);
  assert.equal(frames(0.2), 12);
});

test('the loop gives the controls that share before each step of theirs', () => {
  assert.match(src, /ctr\.dampingFactor=easeShare\(dt\);ctr\.update\(\);/);
});
