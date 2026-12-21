/**
 * 省电模式（设置项 settings.powerSave）：
 * 开启后由 html.power-save 类压缩 CSS 装饰动画与过渡，并停止精灵待机 / 攻击帧的 JS 定时循环，
 * 效果等同系统「减少动态效果」（prefers-reduced-motion），但可由玩家在设置里手动开关。
 */
let enabled = false;
const listeners = new Set<() => void>();

export function isPowerSave(): boolean {
  return enabled;
}

export function setPowerSave(on: boolean): void {
  if (enabled === on) return;
  enabled = on;
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('power-save', on);
  }
  for (const fn of [...listeners]) fn();
}

export function subscribePowerSave(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
