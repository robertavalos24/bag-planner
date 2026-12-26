import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const walk = (dir, base = '') =>
  readdirSync(join(dir, base), { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? walk(dir, base + d.name + '/') : [base + d.name]);

// Fills in the service worker (public/sw.js) once the build is written: the list of built files to keep for
// offline use, and a cache name that changes whenever any file of the site changes.
function offlineFiles() {
  return {
    name: 'offline-files',
    apply: 'build',
    writeBundle({ dir }) {
      const all = walk(dir).filter((f) => f !== 'sw.js').sort();
      const hash = createHash('sha256');
      for (const f of all) hash.update(f).update(readFileSync(join(dir, f)));
      const files = all.filter((f) => f.startsWith('assets/')).map((f) => './' + f);
      const sw = join(dir, 'sw.js');
      let filled = 0;
      const out = readFileSync(sw, 'utf8')
        .replace("const CACHE = 'stitch-draft-dev';", () => (filled++, `const CACHE = 'stitch-draft-${hash.digest('hex').slice(0, 12)}';`))
        .replace('const FILES = [];', () => (filled++, `const FILES = ${JSON.stringify(files)};`));
      // stop the build rather than ship a worker that keeps the wrong files
      if (filled !== 2 || !files.length) throw new Error('offline-files: could not fill in the file list and cache name in sw.js');
      writeFileSync(sw, out);
    },
  };
}

export default defineConfig({
  // relative paths, so the built app works from any folder (for example GitHub Pages at /bag-planner/)
  base: './',
  // three.js is most of the planner's script (some 600 kB of 810); it is loaded once and kept by the service
  // worker. The build warns when a script passes this size in kB, so a jump in it is noticed.
  // two pages: the front page and the planner
  build: { chunkSizeWarningLimit: 900, rollupOptions: { input: { home: 'index.html', planner: 'planner.html' } } },
  plugins: [offlineFiles()],
});
