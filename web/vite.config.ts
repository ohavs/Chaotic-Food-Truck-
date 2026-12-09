import { defineConfig } from 'vite';
// base './' = works on GitHub Pages (/Chaotic-Food-Truck-/) and any static host.
export default defineConfig({
  base: './',
  build: { assetsDir: 'js', target: 'es2022', chunkSizeWarningLimit: 4000, assetsInlineLimit: 0,
    // two pages: the game, and the sound board (every sound with where it plays)
    rollupOptions: { input: { main: 'index.html', sounds: 'sounds.html' } } },
  server: { host: true },
});
