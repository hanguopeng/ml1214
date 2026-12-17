import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// base './' 让构建产物可部署在任意子路径（静态托管 / 小程序 web-view / Capacitor）
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1500,
    // Vite 8（Rolldown）：将框架运行时与状态库拆分为独立 vendor chunk，利于长期缓存
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor',
              test: /node_modules[\\/](react|react-dom|scheduler|zustand)[\\/]/,
            },
          ],
        },
      },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
