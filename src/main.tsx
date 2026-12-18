import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/fonts.css';
import './styles/global.css';
import './styles/a11y.css';
import './styles/systems.css';
import './styles/convenience.css';
import './styles/tutorial.css';
import './styles/w3.css';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useGame } from './game/store';
import { useUi } from './game/uiStore';
import { initTelemetry, reportError } from './game/telemetry';

declare global {
  interface Window {
    /** 调试 / 自动化测试句柄（单机游戏，无安全风险） */
    __starbond?: { game: typeof useGame; ui: typeof useUi };
  }
}

window.__starbond = { game: useGame, ui: useUi };

// ==================== 诊断：渲染前安装全局错误钩子 ====================
initTelemetry();
window.addEventListener('error', (e) => {
  reportError('error', e.error ?? e.message ?? 'unknown error', `window.error ${e.filename ?? ''}:${e.lineno ?? 0}`.trim());
});
window.addEventListener('unhandledrejection', (e) => {
  reportError('rejection', e.reason ?? 'unhandledrejection', 'unhandledrejection');
});
// 发版后旧页面懒加载旧 chunk 404：记录后重载一次（sessionStorage 去重，避免循环刷新）
window.addEventListener('vite:preloadError', (e) => {
  e.preventDefault();
  reportError('preload', String((e as Event & { payload?: unknown }).payload ?? 'preload error'), 'vite:preloadError');
  try {
    if (!sessionStorage.getItem('starbond-preload-reload')) {
      sessionStorage.setItem('starbond-preload-reload', '1');
      window.location.reload();
    }
  } catch {
    /* ignore */
  }
});

// PWA：生产环境注册 Service Worker（原生壳内跳过），支持离线游玩
const isNativeShell = typeof (window as unknown as { Capacitor?: unknown }).Capacitor !== 'undefined';
if (import.meta.env.PROD && 'serviceWorker' in navigator && !isNativeShell) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      reportError('error', err, 'sw.register');
    });
  });
}

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('Root element not found');

createRoot(rootEl, {
  onUncaughtError: (error, info) => reportError('render', error, `uncaught ${info.componentStack ?? ''}`.slice(0, 280)),
  onCaughtError: (error, info) => reportError('render', error, `caught ${info.componentStack ?? ''}`.slice(0, 280)),
  onRecoverableError: (error) => reportError('render', error, 'recoverable'),
}).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
