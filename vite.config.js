import { defineConfig } from 'vite';

export default defineConfig({
  // relative paths, so the built app works from any folder (for example GitHub Pages at /bag-planner/)
  base: './',
  // three.js is most of the bundle; it is loaded once and cached by the service worker
  build: { chunkSizeWarningLimit: 800 },
});
