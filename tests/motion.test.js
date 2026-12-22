// The pace of the 3D picture's moves (src/motion.js), and that the planner's loop keeps to it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FRAME_MOST, frameTime } from '../src/motion.js';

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
