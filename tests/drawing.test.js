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
  assert.match(src, /const draw=\(\)=>\{R3\.stale=false;[^}]*renderer\.render\(scene,cam\)\}/);
  const loop = body('const loop=now=>');
  assert.match(loop, /if\(R3\.stale&&!R3\.paused\)draw\(\)/);
  // the bag opening or shutting, and the camera gliding to a view, ask for one at every step
  assert.ok((loop.match(/redraw\(\)|recast\(\)/g) || []).length >= 2, 'both moves ask for frames');
});

test('everything that changes the picture asks for a frame', () => {
  assert.match(src, /function redraw\(\)\{if\(R3\)R3\.stale=true\}/);
  // nothing is drawn until the first bag asks: the bare stand is never shown on its own
  assert.match(src, /clear:1,stale:false,/);
  // a new bag, a new view, the bag set open or shut at once, the shape dots shown or hidden
  for (const name of ['function build3D()', 'function camTo(', 'function setOpen(', 'function buildHandles(']) assert.match(body(name), /redraw\(\)|recast\(\)/, name);
  // the view turned by hand, and its easing to rest
  assert.match(src, /ctr\.addEventListener\('change',redraw\)/);
  // the samples closing over a bag that changed under them; the graphics card given back; the page shown again
  assert.match(src, /pause:on=>\{if\(R3\)\{R3\.paused=on;redraw\(\)\}\}/);
  assert.match(src, /addEventListener\('webglcontextrestored',\(\)=>\{[^}]*recast\(\)\}\)/);
  assert.match(src, /addEventListener\('visibilitychange',redraw\)/);
});

// The bag's shadow is a picture of its own, taken from the lamp, and a soft one takes a third of the work of a
// frame. It changes when the bag does, not when the view turns: so it is taken again for a new bag, for a bag
// opening or shutting, and when the graphics card is given back (its pictures went with it), and kept otherwise.
// Turning the bag by hand is then quicker than it was with the old hard-edged shadow.
test('the shadow is cast again only when the bag changes, and kept while the view turns', () => {
  assert.match(src, /renderer\.shadowMap\.autoUpdate=false/, 'three.js is not left to cast it on every frame');
  assert.match(src, /function recast\(\)\{if\(R3\)\{R3\.cast=true;R3\.stale=true\}\}/, 'asking for a new shadow asks for a frame too');
  assert.match(src, /const draw=\(\)=>\{R3\.stale=false;renderer\.shadowMap\.needsUpdate=R3\.cast;R3\.cast=false;renderer\.render\(scene,cam\)\}/);
  assert.match(src, /clear:1,stale:false,cast:true\}/, 'the first picture casts it');
  // a new bag, and its lamp moved to suit it; the bag set open or shut at once; each step of its opening
  for (const name of ['function build3D()', 'function setOpen(']) assert.match(body(name), /recast\(\)/, name);
  const loop = body('const loop=now=>');
  assert.match(loop, /R3\.bag\.pose\(R3\.open\);[^;]*;recast\(\)/, 'each step of the bag opening');
  // the camera gliding, the view turned by hand, a named view, the shape dots: the shadow stays as it is
  assert.match(loop, /lerpVectors\(f\.t0,f\.t1,k\);redraw\(\)/);
  assert.match(src, /ctr\.addEventListener\('change',redraw\)/);
  for (const name of ['function camTo(', 'function buildHandles(']) assert.doesNotMatch(body(name), /recast\(\)/, name);
});

// A new size wipes the picture, and the frame's turn to draw has passed by then (the browser tells of a new size
// after it). Left to the next frame, the picture showed empty in between: dragging the window's edge made the bag
// blink. So it is drawn in the same turn, and whether or not the samples lie over it, since it shows round them.
test('a picture given a new size is drawn again at once, so it never shows wiped', () => {
  const size = body('const size=()=>');
  assert.match(size, /renderer\.setSize\(w,h,false\);[\s\S]*if\(R3\.bag\)draw\(\)/);
  assert.doesNotMatch(size, /paused/);
});

// The toolbar is watched because its height says how much of the picture is clear of it. Its width changes far more
// often (the Open button reads Close once the bag is open), and that changes nothing in the picture. Sized again all
// the same, the bag was wiped and drawn a second time in the first frame of every opening and shutting: twice the
// wait for that frame where 3D is drawn without a graphics card.
test('a toolbar that only changed its width neither sizes nor draws the picture again', () => {
  assert.match(src, /let sized='';/, 'what the picture was last sized for is kept');
  const size = body('const size=()=>');
  // the same width, height and clear band again ends there, before anything is set, wiped or drawn
  assert.match(size, /const now=w\+' '\+h\+' '\+under;if\(now===sized\)return;sized=now;[\s\S]*renderer\.setSize\(w,h,false\)/);
  // a picture that was hidden is sized afresh when it shows again
  assert.match(size, /if\(!w\|\|!h\)\{sized='';return\}/);
});
