import { defineConfig } from 'vite';

export default defineConfig({
  // Root is the project directory itself (index.html at root)
  root: '.',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  // Allow env variables prefixed with VITE_
  envPrefix: 'VITE_',
});
