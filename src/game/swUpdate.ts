// Service Worker 新版本就绪通知（W4-4）：SW 更新激活后由 main.tsx 标记，App 顶部展示刷新提示。
// 不持久化、不写存档；纯内存可单测。
let ready = false;
const listeners = new Set<() => void>();

export function markSwUpdateReady(): void {
  if (ready) return;
  ready = true;
  listeners.forEach((listener) => listener());
}

export function isSwUpdateReady(): boolean {
  return ready;
}

export function subscribeSwUpdate(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 仅供测试：重置模块内状态 */
export function resetSwUpdateState(): void {
  ready = false;
  listeners.clear();
}
