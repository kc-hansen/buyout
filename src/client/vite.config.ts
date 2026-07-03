import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base so the build works at any GitHub Pages path (user.github.io/repo/)
  base: './',
  server: {
    port: 5199,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    target: 'es2022',
  },
});
