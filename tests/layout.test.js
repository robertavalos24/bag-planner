// The planner's screen: nothing stays written over the picture of the bag. Its name, materials and size head the
// panel beside the picture (under it on a narrow screen), and on a phone undo and redo stand beside the name, so
// the toolbar over the picture's foot keeps to one row. How it looks is checked in a browser; these tests hold the
// parts of it that the page, its styles and its script must agree on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const html = read('planner.html'), css = read('src/style.css'), js = read('src/main.js');

// the page from the element with one id up to the element with another
const part = (id, next) => html.slice(html.indexOf(`id="${id}"`), html.indexOf(`id="${next}"`));
// the rules for phones: everything inside the blocks for screens up to 600px wide
function phoneRules() {
  const open = '@media(max-width:600px){', out = [];
  for (let at = css.indexOf(open); at >= 0; at = css.indexOf(open, at + 1)) {
    let depth = 0, i = at + open.length - 1;
    const from = i + 1;
    for (; i < css.length; i++) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}' && --depth === 0) break;
    }
    out.push(css.slice(from, i));
  }
  assert.ok(out.length, 'the styles have rules for phones');
  return out;
}

test('the bag’s name, materials and size head the panel, outside the picture', () => {
  const view = part('view', 'ctl'), plate = part('plate', 'tabs');
  assert.ok(html.indexOf('id="ctl"') < html.indexOf('id="plate"') && html.indexOf('id="plate"') < html.indexOf('id="tabs"'), 'the name card is the first thing in the panel');
  for (const id of ['pName', 'pMat', 'dims']) {
    assert.ok(plate.includes(`id="${id}"`), id + ' is in the name card');
    assert.ok(!view.includes(`id="${id}"`), id + ' is not over the picture');
  }
  assert.match(plate, /<h2 id="pName">/, 'the name is a heading under the page’s own');
  // over the picture: only the toolbar, the hint that goes by itself or at the first touch, a dragged dot’s value, the message
  // shown when the 3D view cannot start, and a message that shows for a few seconds (an idea chosen, a file saved)
  assert.deepEqual([...view.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]).filter((id) => !['undo', 'redo', 'openBag', 'vHandles'].includes(id)), ['hint', 'vbar', 'tip', 'err', 'toast']);
  assert.doesNotMatch(css, /#plate\{[^}]*position:absolute/, 'the name card takes its own room');
});

test('the hint over the picture goes at the first touch or by itself, and comes back when what it says changes', () => {
  assert.match(js, /const hinted=fadingHint\(\$\('hint'\)\);/, 'how long it stays is counted in hint.js');
  assert.match(js, /const touched=e=>\{if\(!e\.target\.closest\('#vbar'\)\)hinted\.hide\(\)\}/);
  assert.match(js, /view\.addEventListener\('pointerdown',touched,true\);view\.addEventListener\('wheel',touched,/);
  assert.match(js, /function hint\(\)\{\s*hinted\.say\(!R3\?''/);
  assert.match(js, /if\(!R3\.paused\)hinted\.tick\(dt\);/, 'counted in the view’s own frames, and not while the samples are open over it');
  // the page carries the first hint itself, so it shows before the script has run
  assert.match(html, /<p id="hint">Drag a dot to reshape, or the bag to turn it\.<\/p>/);
  assert.ok(js.includes("'Drag a dot to reshape, or the bag to turn it.'"), 'and the script says the same, so it does not flash');
});

test('undo and redo stand in the toolbar and again beside the name', () => {
  const plate = part('plate', 'tabs'), bar = part('vbar', 'tip');
  for (const [name, text] of [['the name card', plate], ['the toolbar', bar]]) {
    assert.match(text, /class="(grp )?hist"/, name + ' has the pair');
    for (const act of ['undo', 'redo']) {
      const button = new RegExp(`<button[^>]*data-do="${act}"[^>]*>`).exec(text);
      assert.ok(button, `${name} has ${act}`);
      assert.match(button[0], new RegExp(`aria-label="${act[0].toUpperCase() + act.slice(1)}"`), `${act} is named in ${name}`);
      assert.match(button[0], / disabled/, `${act} starts switched off in ${name}`);
    }
  }
  // one script line switches each pair on and off, and one gives it its click, whichever pair is showing
  assert.match(js, /querySelectorAll\('\[data-do\]'\)/);
  assert.doesNotMatch(js, /\$\('(undo|redo)'\)/, 'the script reaches the buttons through data-do, not one pair’s ids');
});

test('only one pair shows at a time: the name card’s on a phone, the toolbar’s on anything wider', () => {
  const blocks = phoneRules(), phone = blocks.join('\n'), wide = blocks.reduce((all, b) => all.replace(b, ''), css);
  assert.match(wide, /#plate \.hist\{display:none\}/, 'the name card’s pair is hidden by default');
  assert.match(phone, /#plate \.hist\{display:flex/, 'and shown on a phone');
  assert.match(phone, /#vbar \.hist\{display:none\}/, 'where the toolbar’s pair is hidden');
});

test('on a phone the toolbar’s buttons share one row', () => {
  const phone = phoneRules().join('\n');
  assert.match(phone, /#vbar\{[^}]*width:auto/, 'the toolbar spans the view');
  assert.match(phone, /#vbar button\{[^}]*flex:1 1 auto/, 'and its buttons share the width');
  assert.match(phone, /#vbar \.grp\{[^}]*flex:4 1 auto/, 'the four views between them taking four shares');
});

test('Reshape is not pressed while the bag is open, and pressing it then closes the bag to show the dots', () => {
  // the dots mark the closed bag: one place sets the button's look, from the dots' switch and whether the bag is open
  assert.match(js, /function reshapeBtn\(\)\{[^\n]*aria-pressed[^\n]*R3\.showH&&!R3\.openTo/);
  // opening and closing the bag bring the button up to date
  const setOpen = js.slice(js.indexOf('function setOpen(on){'), js.indexOf('function hint(){'));
  assert.match(setOpen, /reshapeBtn\(\)/);
  // pressing it on an open bag closes the bag and shows the dots, and never leaves the button's look to chance
  const click = js.split('\n').find((l) => l.startsWith("$('vHandles').onclick="));
  assert.ok(click, 'the button has a click handler');
  assert.match(click, /R3\.openTo\)\{R3\.showH=true;[^}]*setOpen\(false\)/);
  assert.match(click, /reshapeBtn\(\)/);
  assert.doesNotMatch(click, /setAttribute\('aria-pressed',R3\.showH\)/);
});

// A message (an idea chosen, a file saved) used to sit at the foot of the window, where on a wide screen it covered
// the picture's toolbar, and it had only half the window's width for its words.
test('a message shows at the head of the picture, clear of the toolbar at its foot, with room for its words', () => {
  assert.ok(part('view', 'ctl').includes('<div id="toast" role="status"></div>'), 'it is inside the picture, so it is centred on it');
  const rule = css.match(/\n#toast\{([^}]*)\}/)[1];
  assert.match(rule, /position:absolute/);
  assert.match(rule, /top:\d+px/);
  assert.doesNotMatch(rule, /bottom:/);
  assert.match(rule, /width:max-content;max-width:min\(\d+px,calc\(100% - \d+px\)\)/);
  // in one column the page scrolls and the picture with it, so there the message stays in the window, under the header
  const from = css.indexOf('@media(max-width:900px){'), narrow = css.slice(from, css.indexOf('\n@media', from));
  assert.match(narrow, /#toast\{position:fixed;top:calc\(var\(--hdr,\d+px\) \+ \d+px\)\}/);
});

// Beside the panel the picture is at its narrowest just over 900px, where the toolbar's eight buttons ran to a
// second row.
test('on the narrowest two-column screens the toolbar’s buttons stand closer, to keep to one row', () => {
  const open = '@media(min-width:901px) and (max-width:960px){', from = css.indexOf(open);
  assert.ok(from > 0, 'there are rules for 901 to 960px');
  const band = css.slice(from, css.indexOf('}}', from));
  const inline = (sel) => +css.match(new RegExp(`\\n${sel}\\{[^}]*padding(?:-inline)?:(?:\\d+px )?(\\d+)px`))[1];
  const tight = (sel) => +band.match(new RegExp(`${sel}\\{[^}]*padding-inline:(\\d+)px`))[1];
  assert.ok(tight('#vbar button') <= inline('#vbar button') - 4, 'the buttons give up at least 4px a side');
  assert.ok(tight('#vbar button\\.open') < inline('#vbar button\\.open'));
  assert.match(band, /#vbar\{[^}]*gap:2px/);
});
