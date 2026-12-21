// Export helpers: plain file downloads, DXF for cutting machines, and
// tiled 1:1 printing on home printer paper.

export function downloadBlob(filename, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ---------- DXF (AutoCAD R12 ASCII, millimetres) ---------- */

// Pieces come in centimetres with y up, the same as DXF, so only scale.
// Layers: CUT (cut outline), STITCH (stitch line, open where a piece is
// stitched on only some sides), HOLES (punch marks as
// 1 mm circles), FOLD (fold lines), LINING (lining and pocket outlines),
// LABEL (piece names).
// Crochet pieces are worked, not cut, so they are left out.
export function buildDXF(pieces, { holeDiameter = 1, gap = 12 } = {}) {
  const laid = packPieces(pieces.filter((p) => !p.crochet), gap);
  const out = [];
  const g = (code, value) => out.push(String(code), String(value));

  g(0, 'SECTION'); g(2, 'HEADER');
  g(9, '$INSUNITS'); g(70, 4); // millimetres
  g(9, '$MEASUREMENT'); g(70, 1);
  g(0, 'ENDSEC');

  g(0, 'SECTION'); g(2, 'TABLES');
  g(0, 'TABLE'); g(2, 'LAYER'); g(70, 6);
  for (const [name, colour] of [['CUT', 7], ['STITCH', 4], ['HOLES', 1], ['FOLD', 30], ['LINING', 3], ['LABEL', 8]]) {
    g(0, 'LAYER'); g(2, name); g(70, 0); g(62, colour); g(6, 'CONTINUOUS');
  }
  g(0, 'ENDTAB');
  g(0, 'ENDSEC');

  g(0, 'SECTION'); g(2, 'ENTITIES');
  const polyline = (layer, pts, ox, oy, closed = true) => {
    g(0, 'POLYLINE'); g(8, layer); g(66, 1); g(70, closed ? 1 : 0);
    for (const [x, y] of pts) {
      g(0, 'VERTEX'); g(8, layer); g(10, (x * 10 + ox).toFixed(3)); g(20, (y * 10 + oy).toFixed(3));
    }
    g(0, 'SEQEND'); g(8, layer);
  };
  for (const { p, ox, oy, box } of laid) {
    for (let copy = 0; copy < p.count; copy++) {
      const dx = copy * (box.w + gap);
      polyline(p.lining ? 'LINING' : 'CUT', p.cut, ox + dx, oy);
      if (!p.nostitch && p.stitch) polyline('STITCH', p.stitch, ox + dx, oy, !p.stitchOpen);
      for (const h of p.holes) {
        g(0, 'CIRCLE'); g(8, 'HOLES');
        g(10, (h[0] * 10 + ox + dx).toFixed(3)); g(20, (h[1] * 10 + oy).toFixed(3)); g(40, holeDiameter / 2);
      }
      if (p.folds) {
        for (const fy of p.folds) {
          polyline('FOLD', [[-p.foldW, fy], [p.foldW, fy]], ox + dx, oy, false);
        }
      }
      g(0, 'TEXT'); g(8, 'LABEL');
      g(10, (box.x0 + ox + dx + 4).toFixed(3)); g(20, (box.y0 + oy + 4).toFixed(3)); g(40, 5);
      g(1, `${p.name}${p.mat ? ` (${p.mat})` : ''} ${copy + 1}/${p.count}`.replace(/[^\x20-\x7e]/g, '-'));
    }
  }
  g(0, 'ENDSEC');
  g(0, 'EOF');
  return out.join('\n') + '\n';
}

// Simple shelf packing in mm. Every copy of a piece is laid out, side by side.
function packPieces(pieces, gap) {
  const items = pieces.map((p) => {
    const xs = p.cut.map((q) => q[0] * 10), ys = p.cut.map((q) => q[1] * 10);
    const box = { x0: Math.min(...xs), y0: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    return { p, box, rowW: box.w * p.count + gap * (p.count - 1) };
  }).sort((a, b) => b.box.h - a.box.h);
  const maxW = Math.max(900, ...items.map((i) => i.rowW));
  let x = 0, y = 0, rowH = 0;
  for (const it of items) {
    if (x > 0 && x + it.rowW > maxW) { x = 0; y += rowH + gap; rowH = 0; }
    it.ox = x - it.box.x0;
    it.oy = -(y + it.box.h) - it.box.y0; // rows go downward from the origin
    x += it.rowW + gap;
    rowH = Math.max(rowH, it.box.h);
  }
  return items;
}

/* ---------- tiled printing ---------- */

const PAPER = { letter: { w: 215.9, h: 279.4, name: 'US Letter' }, a4: { w: 210, h: 297, name: 'A4' } };

// Split a full-size sheet (inner SVG markup plus its mm viewBox) into pages
// that overlap by `overlap` mm, each with a page label and alignment marks.
// sheet.boxes (optional) lists [x, y, w, h] of the content, so blank pages are left out.
export function tilePages(sheet, paperKey = 'letter', { margin = 10, overlap = 10 } = {}) {
  const paper = PAPER[paperKey] || PAPER.letter;
  const tw = paper.w - 2 * margin, th = paper.h - 2 * margin;
  const stepX = tw - overlap, stepY = th - overlap;
  const cols = Math.max(1, Math.ceil((sheet.w - overlap) / stepX));
  const rows = Math.max(1, Math.ceil((sheet.h - overlap) / stepY));
  const pages = [];
  // skip pages that would print blank: no piece (or the title block) reaches them
  const hasContent = (x, y) => !sheet.boxes || sheet.boxes.some(([bx, by, bw, bh]) => bx < x + tw && bx + bw > x && by < y + th && by + bh > y);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = sheet.x + c * stepX, y = sheet.y + r * stepY;
      if (!hasContent(x, y)) continue;
      const label = `${String.fromCharCode(65 + r)}${c + 1}`;
      const marks = [
        c > 0 ? `<line x1="${x + overlap}" y1="${y}" x2="${x + overlap}" y2="${y + th}" stroke="#c0613f" stroke-width="0.25" stroke-dasharray="2 2"/>` : '',
        r > 0 ? `<line x1="${x}" y1="${y + overlap}" x2="${x + tw}" y2="${y + overlap}" stroke="#c0613f" stroke-width="0.25" stroke-dasharray="2 2"/>` : '',
        `<rect x="${x}" y="${y}" width="${tw}" height="${th}" fill="none" stroke="#999" stroke-width="0.2"/>`,
        `<text x="${x + tw - 3}" y="${y + th - 3}" font-size="5" text-anchor="end" fill="#999">${label} · row ${r + 1} of ${rows}, column ${c + 1} of ${cols}</text>`,
      ].join('');
      pages.push(`<section class="page"><svg xmlns="http://www.w3.org/2000/svg" width="${tw}mm" height="${th}mm" viewBox="${x} ${y} ${tw} ${th}" font-family="Arial, Helvetica, sans-serif" fill="#1C1917">${sheet.inner}${marks}</svg></section>`);
    }
  }
  return { pages, rows, cols, paper, margin };
}

export function printTiles(sheet, paperKey) {
  const { pages, rows, cols, paper, margin } = tilePages(sheet, paperKey);
  const doc = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Bag pattern, ${pages.length} pages</title>
<style>@page{size:${paper.w}mm ${paper.h}mm;margin:${margin}mm}html,body{margin:0}.page{break-after:page;page-break-after:always}.page:last-child{break-after:auto}svg{display:block}</style>
</head><body>${pages.join('')}</body></html>`;
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.append(frame);
  frame.contentDocument.open();
  frame.contentDocument.write(doc);
  frame.contentDocument.close();
  const go = () => {
    frame.contentWindow.focus();
    frame.contentWindow.print();
    setTimeout(() => frame.remove(), 60000);
  };
  if (frame.contentDocument.fonts) frame.contentDocument.fonts.ready.then(go);
  else setTimeout(go, 300);
  return { count: pages.length, rows, cols, paper: paper.name };
}
