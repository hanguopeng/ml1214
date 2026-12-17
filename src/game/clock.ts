/**
 * 可注入时钟：业务代码统一通过 clockNow() 取当前时间，
 * 测试可用 setClock() 固定时间，便于迁移测试 / 埋点测试复现。
 */
export type Clock = () => number;

let current: Clock = () => Date.now();

export function clockNow(): number {
  return current();
}

export function setClock(fn: Clock): void {
  current = fn;
}

export function resetClock(): void {
  current = () => Date.now();
}
