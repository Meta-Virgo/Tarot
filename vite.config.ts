import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // 避免将同一构建环境中其他站点的前端参数带入塔罗。
  envPrefix: ['VITE_TAROT_API_ENDPOINT', 'VITE_TAROT_MODEL', 'VITE_TAROT_PROXY_MODEL'],
  server: {
    port: 3000,
  },
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    }
  }
});
