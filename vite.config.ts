import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './'：构建产物可放在任意子路径（itch.io / GitHub Pages / 本地静态服务器）
export default defineConfig(({ mode }) => mode === 'minitool' ? {
  base: './',
  publicDir: 'src/arcade/entry',
  build: {
    target: ['es2017', 'chrome61'],
    cssTarget: 'chrome61',
    outDir: 'output/minitool',
    lib: { entry: 'src/arcade/main.ts', name: 'NightExpress', formats: ['iife'], fileName: () => 'game.js' },
  },
} : {
  base: './',
  plugins: [react()],
  server: { port: 3000, host: true },
  build: {
    target: 'es2020',
    outDir: 'dist',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: ['index.html', 'arcade/index.html'],
      output: { manualChunks: { three: ['three'], react: ['react', 'react-dom'] } },
    },
  },
});
