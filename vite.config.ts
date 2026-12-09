import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './'：构建产物可放在任意子路径（itch.io / GitHub Pages / 本地静态服务器）
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { port: 3000, host: true },
  build: {
    target: 'es2020',
    outDir: 'dist',
    chunkSizeWarningLimit: 900,
    rollupOptions: { output: { manualChunks: { three: ['three'], react: ['react', 'react-dom'] } } },
  },
});
