/** 测试用内存 Storage（node 环境无 localStorage） */
export class MemoryStorage implements Storage {
  private map = new Map<string, string>();

  get length(): number {
    return this.map.size;
  }

  clear(): void {
    this.map.clear();
  }

  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }

  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
}

/** 安装 localStorage / sessionStorage 替身，返回还原函数 */
export function installStorage(): { local: MemoryStorage; session: MemoryStorage; restore: () => void } {
  const local = new MemoryStorage();
  const session = new MemoryStorage();
  const g = globalThis as unknown as Record<string, unknown>;
  const prevLocal = Object.getOwnPropertyDescriptor(g, 'localStorage');
  const prevSession = Object.getOwnPropertyDescriptor(g, 'sessionStorage');
  Object.defineProperty(g, 'localStorage', { value: local, configurable: true, writable: true });
  Object.defineProperty(g, 'sessionStorage', { value: session, configurable: true, writable: true });
  return {
    local,
    session,
    restore: () => {
      if (prevLocal) Object.defineProperty(g, 'localStorage', prevLocal);
      else delete g.localStorage;
      if (prevSession) Object.defineProperty(g, 'sessionStorage', prevSession);
      else delete g.sessionStorage;
    },
  };
}
