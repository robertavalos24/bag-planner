// The way back from a bag that has settled (src/slouch.js) to the bag as it was cut and sewn: undo(warp) is the
// move that takes every settled point back to where it was built. Settling moves each point by a little that
// changes slowly from place to place, so the way back is found by stepping towards it: each round corrects the
// guess by how far the move takes it past the point.
export function undo(warp, rounds = 24) {
  const t = [0, 0, 0];
  return {
    mid: warp.mid,
    at: (x, y, z, out = [0, 0, 0]) => {
      let px = x, py = y, pz = z;
      for (let i = 0; i < rounds; i++) { warp.at(px, py, pz, t); px += x - t[0]; py += y - t[1]; pz += z - t[2]; }
      out[0] = px; out[1] = py; out[2] = pz;
      return out;
    },
  };
}
