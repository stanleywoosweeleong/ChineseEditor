import { defineConfig } from 'vite';

export default defineConfig({
  root: 'app',
  base: '/ChineseEditor/',
  build: { outDir: '../dist', emptyOutDir: true },
});
