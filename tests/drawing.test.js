// The 3D picture is drawn when something in it has changed, not on every frame: a bag standing still costs nothing.
// Drawn every frame, it kept a phone's graphics chip busy for a picture that did not move, and where 3D is drawn
// without a graphics card (a third of a second a frame) it left the whole page three frames a second to answer in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
// the body of the function or block that starts at `from`, braces and all
function body(from) {
  const i = src.indexOf(from);
  assert.ok(i >= 0, 'main.js has ' + from);
  const open = src.indexOf('{', i);
  for (let k = open, depth = 0; k < src.length; k++) {
    if (src[k] === '{') depth++;
    else if (src[k] === '}' && --depth === 0) return src.slice(open, k + 1);
  }
  assert.fail('no end to ' + from);
}

test('the loop draws only when a frame was asked for, and not while the samples lie over the picture', () => {
  assert.equal(src.split('renderer.render(').length - 1, 1, 'the picture is drawn in one place');
  assert.match(src, /const draw=\(\)=>\{R3\.stale=false;renderer\.render\(scene,cam\)\}/);
  const loop = body('const loop=now=>');
  assert.match(loop, /if\(R3\.stale&&!R3\.paused\)draw\(\)/);
  // the bag opening or shutting, and the camera gliding to a view, ask for one at every step
  assert.ok((loop.match(/redraw\(\)/g) || []).length >= 2, 'both moves ask for frames');
});

test('everything that changes the picture asks for a frame', () => {
  assert.match(src, /function redraw\(\)\{if\(R3\)R3\.stale=true\}/);
  // nothing is drawn until the first bag asks: the bare stand is never shown on its own
  assert.match(src, /clear:1,stale:false\}/);
  // a new bag, a new view, the bag set open or shut at once, the shape dots shown or hidden
  for (const name of ['function build3D()', 'function camTo(', 'function setOpen(', 'function buildHandles(']) assert.match(body(name), /redraw\(\)/, name);
  // the view turned by hand, and its easing to rest
  assert.match(src, /ctr\.addEventListener\('change',redraw\)/);
  // the samples closing over a bag that changed under them; the graphics card given back; the page shown again
  assert.match(src, /pause:on=>\{if\(R3\)\{R3\.paused=on;redraw\(\)\}\}/);
  assert.match(src, /addEventListener\('webglcontextrestored',redraw\)/);
  assert.match(src, /addEventListener\('visibilitychange',redraw\)/);
});

// A new size wipes the picture, and the frame's turn to draw has passed by then (the browser tells of a new size
// after it). Left to the next frame, the picture showed empty in between: dragging the window's edge made the bag
// blink. So it is drawn in the same turn, and whether or not the samples lie over it, since it shows round them.
test('a picture given a new size is drawn again at once, so it never shows wiped', () => {
  const size = body('const size=()=>');
  assert.match(size, /renderer\.setSize\(w,h,false\);[\s\S]*if\(R3\.bag\)draw\(\)/);
  assert.doesNotMatch(size, /paused/);
});
