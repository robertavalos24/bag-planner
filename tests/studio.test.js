// The room the bag is lit in. Its floor is 7 below the bag: looking at a glossy panel from e degrees above the
// horizon, the panel mirrors the floor 7 / tan(e) from the middle of the room.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { floorShade, FLOOR_DEPTH } from '../src/studio.js';

const mirrored = (deg) => floorShade(FLOOR_DEPTH / Math.tan((deg * Math.PI) / 180));

test('the floor is a dark card under the bag and a white sweep beyond it', () => {
  assert.ok(floorShade(0) <= 0.1, 'dark right under the bag');
  assert.ok(floorShade(19) >= 0.75, 'white at the walls');
  for (let r = 0; r < 20; r += 0.25) assert.ok(floorShade(r + 0.25) >= floorShade(r), `never darker further out (${r})`);
});

test('a glossy leather mirrors the card from above and the sweep from the front', () => {
  // the Top view looks down from 76°, and the open bag is seen from 54° to about 65°
  for (const e of [76, 65, 54]) assert.ok(mirrored(e) < 0.2, `${e}° above: ${mirrored(e).toFixed(2)}`);
  // the three-quarter view stands 17° above the horizon, the front and side views 7°
  for (const e of [17, 7]) assert.ok(mirrored(e) > 0.7, `${e}° above: ${mirrored(e).toFixed(2)}`);
});
