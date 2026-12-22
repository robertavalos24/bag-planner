// The room the bag is lit in. Its floor is 7 below the bag: looking at a glossy panel from e degrees above the
// horizon, the panel mirrors the floor 7 / tan(e) from the middle of the room.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { floorShade, FLOOR_DEPTH, frameTop } from '../src/studio.js';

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

test('the camera frames an opened bag no higher over it than when it was shut', () => {
  // shut: a crossbody 17 tall under a strap that rises to 72. The picture takes in six tenths of the bag's height
  // of strap; the rest goes out of the top, so the bag fills the view
  const shut = frameTop(72, 17, 0);
  assert.ok(Math.abs(shut - 27.2) < 1e-9, 'got ' + shut);
  // open, its flap standing to 30: the picture ends at the flap, not six tenths of the taller opened bag over it,
  // which left the bag small under a great loop of strap
  assert.equal(frameTop(72, 30, 0, shut), 30);
  // a short flap that stands lower than the shut bag's picture leaves the picture as it was
  assert.ok(Math.abs(frameTop(72, 22, 0, shut) - 27.2) < 1e-9);
  // a bucket opens without anything rising: its picture stays as it was
  const bucket = frameTop(80, 28, 0);
  assert.equal(frameTop(80, 28, 0, bucket), bucket);
  // a bag with no strap is framed to its own top: handles up when shut, fallen when open, a lid standing
  assert.equal(frameTop(54, 54, 0), 54);
  assert.equal(frameTop(32, 32, 0, 54), 32);
  assert.equal(frameTop(47, 47, 0, 30), 47);
  // and a bag that does not stand on the floor is measured from its own base
  assert.ok(Math.abs(frameTop(90, 20, 10) - 26) < 1e-9);
});
