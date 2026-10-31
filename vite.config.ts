import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths so the built game works from any folder,
  // including a GitHub Pages project URL like username.github.io/turbo-kickoff-3d/
  base: './',
  build: {
    // three.js + rapier (with its physics engine built in) are big; that's expected.
    chunkSizeWarningLimit: 6000,
  },
});
