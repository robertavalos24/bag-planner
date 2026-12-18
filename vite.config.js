import { defineConfig } from 'vite';

export default defineConfig({
  // three.js is most of the bundle; it is loaded once and cached by the service worker
  build: { chunkSizeWarningLimit: 800 },
});
