# Hook & Chain Bag Planner

A standalone app for designing saddle-stitched leather bags in 3D and turning them into a 1:1 cutting pattern.

**Open it:** https://robertavalos24.github.io/bag-planner/ (the front page; the planner itself is at `planner.html`)

## Install it as an app

It installs from the browser, gets its own icon and window, and works without a connection once it has been opened.

- **Computer, in Chrome or Edge:** press **Install app** at the top of the page, or the install icon at the right of the address bar.
- **Mac, in Safari:** File, then **Add to Dock**.
- **Android, in Chrome:** press **Install app**, or open the ⋮ menu and choose **Install app** (or **Add to Home screen**).
- **iPhone or iPad, in Safari:** tap the Share button, then **Add to Home Screen**.

Updates arrive by themselves: the next time the app is opened with a connection, it loads the newest version.

## What it does

- **Seven bag styles:** top-handle flap, two-handle flap, crossbody, tote, box bag, bucket and pouch. Shape them with sliders or by dragging the yellow handles on the 3D model.
- **A bag that looks made:** the 3D bag is built the way the real one is sewn. Panels bow gently between their seams, seams show as welts or painted edges, and the flap folds over the top and lies on the front. Top handles are rolled; tote handles and shoulder straps are flat and stitched down both edges, a shoulder strap held by D-rings. Every stitch is a slanted saddle stitch, quilting puffs up between its stitch lines, and an open top shows the inside: the lining you chose, or the leather's flesh side. Each leather has its own grain, shine and depth, the same on the bag and on the samples.
- **Rounded corners:** bottom corners, flap corners (up to a curved, envelope-style flap), and square, punched or fully round ends on straps, handles and pockets. The 3D flap and the flap on the pattern are the same shape.
- **Leather:** twelve leathers, each with its own grain, shine and working tips: eight calfskins and suede, and four genuine exotics (python, lizard, stingray and alligator). Also covers thickness, pricking-iron pitch, stitch line distance and seam allowance.
- **Exotic skins:** exotics are sold by the skin, not by the square foot. The pattern counts how many skins each exotic needs, and the fit check flags any piece too big to cut from one skin (a lizard skin is only about 22 × 50 cm), so you can add a seam, shrink the bag or make that part in another leather.
- **Mixed leathers:** give the body, gusset (or sides and base), back and flap, and straps or handles their own leather and colour, or start from a ready-made mix such as Classic two-tone, Croc flap or Python flap. Choose a part under **Apply to**, then a leather and colour. The 3D bag shows each part in its leather, the pattern labels every piece with its leather (on screen, in print and in the DXF), and the summary lists how much of each leather to buy, each with its own allowance for waste. On flap bags the back and flap are one pattern piece, so they share a leather.
- **Leathers up close:** **See all twelve leathers up close** (under the leather picker) shows a lit 3D sample of each leather, about 8 × 6 cm, with the same grain and shine as the bag, and its cut edge enlarged underneath. Move across a sample to move the light. Each card gives the finish, whether it needs stiffener, how to finish the edges, the usual thickness and how much extra to buy, and for an exotic the size of a skin. Pick a colour to see all twelve in it, and choose a card to use that leather on your bag, or on the part you are changing. The leather picker's swatches are lit samples too.
- **Construction:** edge-stitched, welted or turned seams; an optional lining (pigskin, canvas or microsuede); slip or zip pockets; and fold allowance on flap folds.
- **Holes that line up:** both sides of every seam are punched from the same stitch line. A gusset, box side or bucket wall is cut to the length of the panel's stitch line and carries the same holes, one for one, with a hole on every corner. Each run between corners is spaced evenly, within a fraction of a millimetre of the iron. The seam list gives the hole count and spacing for each seam.
- **Pattern flattening:** a tapered or flared bucket wall is unrolled from its cone into a flat arc. Its back seam is stitched edge to edge, like the base.
- **Hardware and fit check:** flags a clasp too big for the flap, a logo wider than the panel, a strap too narrow for two stitch rows, or an exotic piece bigger than its skin. Suggests D-ring sizes.
- **Outputs:**
  - 1:1 SVG pattern
  - DXF in millimetres for laser cutters and Cricut, with layers CUT, STITCH, HOLES, FOLD, LINING and LABEL
  - tiled printing on US Letter or A4, leaving out blank pages
  - cut list, leather and lining area, thread length, and a hardware list
- **Design files:** save a design to a `.json` file and open it later. The current design is also kept in the browser between visits. Opened files are checked: sizes are kept within the sliders' range and unknown settings fall back to the defaults.
- **Undo:** Undo and Redo, or Ctrl+Z / Cmd+Z and Ctrl+Shift+Z / Cmd+Shift+Z (Ctrl+Y also redoes). Opening a design or starting a new one can be undone too.
- **Front page:** the site opens on a page that shows the seven styles, the mixed-leather ideas, the twelve leathers and the pattern, with links that open the planner on any style or mix (`planner.html#style=tote`, `planner.html#mix=1`). Its pictures are rendered by the planner itself.
- **Install and offline:** it installs as an app on a computer, phone or tablet, with an Install app button where the browser allows it. After the first visit both the front page and the planner open without a connection, fonts included. The installed app opens straight into the planner.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # unit tests for the pattern engine, geometry, the 3D bag's surfaces, design files, exports, mixed leathers, the leather samples, the front page and the app manifest
npm run build    # static site in dist/
```

`dist/` is a plain static site with relative paths, so it works from any folder, for example GitHub Pages at `/bag-planner/`. It can also be hosted on Vercel, Netlify or Cloudflare Pages.

## Deploy

Every push to `main` runs the tests, builds the site and publishes it to GitHub Pages (`.github/workflows/pages.yml`). It can also be run by hand from the Actions tab (Deploy to GitHub Pages, then Run workflow).

One-time setup: in the repository's **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**.

## Code

| File | What it holds |
| --- | --- |
| `src/data.js` | Bag styles, sliders, leathers and option lists |
| `src/design.js` | Checks a design from the browser or a file |
| `src/geometry.js` | Rounded corners, stitch line offsets and hole spacing |
| `src/pattern.js` | The pattern engine: pieces, holes, seams, thread and hardware. No browser code, so it is tested on its own |
| `src/seams.js` | Hardware and fit checks |
| `src/exports.js` | Downloads, DXF and tiled printing |
| `index.html`, `src/home.css`, `src/home.js` | The front page. Its pictures are in `src/home/` |
| `planner.html`, `src/main.js` | The planner: the page, the 3D view, the pattern sheet and the controls |
| `src/bag3d.js` | The 3D bag: panels, seams, flap, handles and straps, hardware, logo and stitches |
| `src/shapes3d.js` | The 3D bag's surfaces (bowed panels, gussets, bucket walls, straps, beads and quilting), in plain geometry, so they are tested on their own |
| `src/leather-material.js` | One leather surface, the same on the bag and on the samples: colour, grain, shine, depth and glaze |
| `src/app-shell.js` | The Install app button and offline worker registration, shared by both pages |
| `src/grain.js` | Leather grain, drawn from fixed seeds: each leather's height map, and from it its colour, normal, shine and depth maps |
| `src/leather-view.js` | Leathers up close: the lit samples, the cut edges and the picker swatches |
| `public/sw.js` | Offline support. The build (`vite.config.js`) gives it the list of files to keep and a cache name for each version |
| `public/manifest.webmanifest` | App name, icons and install screenshots |
| `.github/workflows/pages.yml` | Tests, builds and publishes to GitHub Pages |

## Notes

- three.js is pinned to 0.128 to keep the look of the original prototype. Newer releases change colour management and light intensities, so upgrading means retuning the lighting.
- Swatch first: print the 50 mm check square at 100% scale and punch a test piece before cutting good hide.
