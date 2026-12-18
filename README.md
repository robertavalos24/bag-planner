# Hook & Chain Bag Planner

A standalone web app for designing saddle-stitched leather bags in 3D and turning them into a 1:1 cutting pattern.

## What it does

- **Seven bag styles:** top-handle flap, two-handle flap, crossbody, tote, box bag, bucket and pouch. Shape them with sliders or by dragging the yellow handles on the 3D model.
- **Leather:** eight leather types, each with its own grain, shine and working tips. Also covers thickness, pricking-iron pitch, stitch line distance and seam allowance.
- **Construction:** edge-stitched, welted or turned seams; an optional lining (pigskin, canvas or microsuede); slip or zip pockets; and fold allowance on flap folds.
- **Pattern flattening:** a tapered bucket wall is unrolled from its cone into a flat arc.
- **Seam check:** compares the hole count on both sides of each seam and gives the hole spacing that makes them line up.
- **Hardware and fit check:** flags a clasp too big for the flap, a logo wider than the panel, or a strap too narrow for two stitch rows. Suggests D-ring sizes.
- **Outputs:**
  - 1:1 SVG pattern
  - DXF in millimetres for laser cutters and Cricut, with layers CUT, STITCH, HOLES, FOLD, LINING and LABEL
  - tiled printing on US Letter or A4, leaving out blank pages
  - cut list, leather and lining area, thread length, and a hardware list
- **Design files:** save a design to a `.json` file and open it later. The current design is also kept in the browser between visits.
- **Install and offline:** it can be installed as an app and opens without a connection once it has been loaded.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # unit tests for the DXF, tiling and seam maths
npm run build    # static site in dist/
```

`dist/` is a plain static site. It can be hosted on any static host (Vercel, Netlify, GitHub Pages, Cloudflare Pages).

## Notes

- three.js is pinned to 0.128 to keep the look of the original prototype. Newer releases change colour management and light intensities, so upgrading means retuning the lighting.
- Swatch first: print the 50 mm check square at 100% scale and punch a test piece before cutting good hide.
