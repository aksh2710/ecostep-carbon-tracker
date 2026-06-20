import { defineConfig } from 'vite';

export default defineConfig({
  // Root is the project directory itself (index.html at root)
  root: '.',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        secure: false
      }
    }
  },
  // Allow env variables prefixed with VITE_
  envPrefix: 'VITE_',
});
