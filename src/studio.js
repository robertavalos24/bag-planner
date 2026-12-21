// The room the bag and the samples are shown in, for their soft light and their reflections: a photographer's
// lightbox. Pale walls, a bright floor, a big soft light overhead and another down the left (the key), a narrow
// strip on the right, a rim light behind and a gentle fill from the front. Seen from its middle, as an
// environment map: x to the right, y up, z towards the viewer of the bag's front.
import * as THREE from 'three';

export function studioEnvironment(renderer) {
  const scene = new THREE.Scene(), box = new THREE.BoxGeometry(1, 1, 1), mats = [];
  const lit = (v, side = THREE.FrontSide) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v * 0.985, v * 0.96), side }); mats.push(m); return m; };
  const panel = (v, w, h, d, x, y, z) => { const m = new THREE.Mesh(box, lit(v)); m.scale.set(w, h, d); m.position.set(x, y, z); scene.add(m); };
  const room = new THREE.Mesh(box, lit(0.4, THREE.BackSide));
  room.scale.set(40, 40, 40);
  scene.add(room);
  panel(0.78, 40, 0.2, 40, 0, -7, 0); // the floor, as a white sweep
  panel(3.6, 20, 0.2, 14, -2, 19.6, 3); // overhead
  panel(6, 0.2, 18, 13, -19.6, 6, 6); // the key, left and a little forward
  panel(2.4, 0.2, 14, 5, 19.6, 5, -2); // a strip on the right
  panel(3, 14, 8, 0.2, 2, 9, -19.6); // the rim, behind
  panel(1.5, 16, 9, 0.2, -3, 10, 19.6); // the fill, in front
  const pm = new THREE.PMREMGenerator(renderer), tex = pm.fromScene(scene, 0.03).texture;
  pm.dispose();
  box.dispose();
  for (const m of mats) m.dispose();
  return tex;
}
