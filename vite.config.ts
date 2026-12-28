import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as { version: string };

/** 内容版本号：内容/数值改版时手动 +1（与构建哈希无关，埋点与存档共用）；W3 新增星塔/签到/周常/重铸 → '2'；P1 资源本 → '4'；内容扩容第一批（2 套新符文 + 4 只新灵兽 + 第 6 章）→ '5'；P1 技能升级 → '6'；体验优化第一批 → '9'；队伍方案/星契羁绊/轻后端 → '10'；星契契约 × 觉醒（87 分支 + 契约本 + 契约石）→ '11' */
const CONTENT_VERSION = '11';
/** 构建哈希：每次构建不同，用于 SW 缓存名、埋点 buildHash 与诊断 */
const BUILD_HASH = Date.now().toString(36);

/** 构建后生成 dist/sw-manifest.json：Service Worker 安装时据此预缓存全部 hashed 资源，缓存名绑定构建版本 */
function swManifestPlugin(): Plugin {
  return {
    name: 'starbond-sw-manifest',
    apply: 'build',
    closeBundle() {
      const dist = path.join(ROOT, 'dist');
      const assetsDir = path.join(dist, 'assets');
      if (!fs.existsSync(assetsDir)) return;
      const assets = fs
        .readdirSync(assetsDir)
        .filter((f) => fs.statSync(path.join(assetsDir, f)).isFile())
        .sort()
        .map((f) => `./assets/${f}`);
      const manifest = {
        version: BUILD_HASH,
        contentVersion: CONTENT_VERSION,
        generatedAt: new Date().toISOString(),
        precache: [
          './',
          './index.html',
          './manifest.webmanifest',
          './icon-192.png',
          './icon-512.png',
          ...assets,
        ],
      };
      fs.writeFileSync(path.join(dist, 'sw-manifest.json'), JSON.stringify(manifest, null, 2));
      // 把构建哈希注入 dist/sw.js：sw.js 字节随每次构建变化，浏览器才会检测到新版本并安装新 SW（W4-4）
      const swPath = path.join(dist, 'sw.js');
      if (fs.existsSync(swPath)) {
        const swSrc = fs.readFileSync(swPath, 'utf8');
        const marker = '__STARBOND_BUILD_HASH__';
        if (!swSrc.includes(marker)) throw new Error('dist/sw.js 缺少构建哈希占位符 __STARBOND_BUILD_HASH__');
        fs.writeFileSync(swPath, swSrc.split(marker).join(BUILD_HASH));
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), swManifestPlugin()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __CONTENT_VERSION__: JSON.stringify(CONTENT_VERSION),
    __BUILD_HASH__: JSON.stringify(BUILD_HASH),
  },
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
