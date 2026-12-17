import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/fusion-pixel-12px-proportional-sc';
import '@fontsource/press-start-2p';
import './styles/global.css';
import './styles/a11y.css';
import './styles/systems.css';
import './styles/convenience.css';
import App from './App';
import { useGame } from './game/store';
import { useUi } from './game/uiStore';

declare global {
  interface Window {
    /** 调试 / 自动化测试句柄（单机游戏，无安全风险） */
    __starbond?: { game: typeof useGame; ui: typeof useUi };
  }
}

window.__starbond = { game: useGame, ui: useUi };

// PWA：生产环境注册 Service Worker，支持离线游玩
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // 注册失败不影响游戏
    });
  });
}

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('Root element not found');

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>
);
