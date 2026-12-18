# Hook & Chain Bag Planner

A standalone web app for designing saddle-stitched leather bags in 3D and turning them into a 1:1 cutting pattern.

## What it does

- **Seven bag styles:** top-handle flap, two-handle flap, crossbody, tote, box bag, bucket and pouch. Shape them with sliders or by dragging the yellow handles on the 3D model.
- **Rounded corners:** bottom corners, flap corners (up to a curved, envelope-style flap), and square, punched or fully round ends on straps, handles and pockets. The 3D flap and the flap on the pattern are the same shape.
- **Leather:** eight leather types, each with its own grain, shine and working tips. Also covers thickness, pricking-iron pitch, stitch line distance and seam allowance.
- **Construction:** edge-stitched, welted or turned seams; an optional lining (pigskin, canvas or microsuede); slip or zip pockets; and fold allowance on flap folds.
- **Holes that line up:** both sides of every seam are punched from the same stitch line. A gusset, box side or bucket wall is cut to the length of the panel's stitch line and carries the same holes, one for one, with a hole on every corner. Each run between corners is spaced evenly, within a fraction of a millimetre of the iron. The seam list gives the hole count and spacing for each seam.
- **Pattern flattening:** a tapered or flared bucket wall is unrolled from its cone into a flat arc. Its back seam is stitched edge to edge, like the base.
- **Hardware and fit check:** flags a clasp too big for the flap, a logo wider than the panel, or a strap too narrow for two stitch rows. Suggests D-ring sizes.
- **Outputs:**
  - 1:1 SVG pattern
  - DXF in millimetres for laser cutters and Cricut, with layers CUT, STITCH, HOLES, FOLD, LINING and LABEL
  - tiled printing on US Letter or A4, leaving out blank pages
  - cut list, leather and lining area, thread length, and a hardware list
- **Design files:** save a design to a `.json` file and open it later. The current design is also kept in the browser between visits. Opened files are checked: sizes are kept within the sliders' range and unknown settings fall back to the defaults.
- **Undo:** Undo and Redo, or Ctrl+Z / Cmd+Z and Ctrl+Shift+Z / Cmd+Shift+Z (Ctrl+Y also redoes). Opening a design or starting a new one can be undone too.
- **Install and offline:** it can be installed as an app and opens without a connection once it has been loaded.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # unit tests for the pattern engine, geometry, design files and exports
npm run build    # static site in dist/
```

`dist/` is a plain static site with relative paths, so it works from any folder, for example GitHub Pages at `/bag-planner/`. It can also be hosted on Vercel, Netlify or Cloudflare Pages.

## Code

| File | What it holds |
| --- | --- |
| `src/data.js` | Bag styles, sliders, leathers and option lists |
| `src/design.js` | Checks a design from the browser or a file |
| `src/geometry.js` | Rounded corners, stitch line offsets and hole spacing |
| `src/pattern.js` | The pattern engine: pieces, holes, seams, thread and hardware. No browser code, so it is tested on its own |
| `src/seams.js` | Hardware and fit checks |
| `src/exports.js` | Downloads, DXF and tiled printing |
| `src/main.js` | The page, the 3D model and the pattern sheet |

## Notes

- three.js is pinned to 0.128 to keep the look of the original prototype. Newer releases change colour management and light intensities, so upgrading means retuning the lighting.
- Swatch first: print the 50 mm check square at 100% scale and punch a test piece before cutting good hide.
