# Round 2 · 前端架构师（frontend）

## Q-frontend

**① F4 sprites.json**：现状 43.8KB raw / 5.6KB gzip。单只 48×48 试点（九尾天狐 3 帧，估算 +7~10KB raw）可留基础 sprites.json（≤60KB）；25 只全量 +58KB raw（gzip +12~18KB，art 估算）静态会到 ~102KB raw 击穿阈值，必须拆 `sprites-hd.json` 懒加载 chunk（按物种或整包 `import()`），单列预算 ≤80KB raw / ≤20KB gzip，计入总 JS ≤180KB gzip（现 156KB，余量 24KB）；全量前实测 gzip，超则改压缩位图/按需物种 JSON。基础 sprites.json 仍 ≤60KB raw，仅留给 P1-6 新灵兽（≤+7KB）。

**② F5 合并清单（W1，D0–D5）**：D0 qa：git init + `.gitignore` + 基线提交。frontend（D0.5–D2，3d）：`src/game/save/`（迁移/校验/备份/导入导出，1.5d）+ 迁移测试（0.5d）+ 错误捕获（main.tsx 钩子、createRoot 回调、preloadError、ErrorBoundary，0.5d）+ `check-budget.mjs`/`budget.json`（0.5d）。qa 并行（D1–D3，2d）：GitHub Actions 单 job（npm ci→tsc→vitest→build→budget→e2e）、40 处 waitForTimeout 改 expect.poll、装 chromium、禁本机通道。D3–D4：埋点本地环形（`src/game/telemetry.ts` 统一 `track()`/`reportError()`；`starbond-telemetry-v1` 500 条，错误独立 `starbond-errlog` 30 条）+ Settings 导出诊断；platform 并行字体去 woff+子集化、SW 预缓存（可延至 W2 D1）。本地/CI 共用 `npm run verify`。**W1 可完成核心门**（迁移+测试+错误+预算 warn+CI 绿），前提 D0 建仓、3 人并行；上报端与 Clock 仅留接口。

**③ F5 接口签名**：
```ts
export interface SaveEnvelope { version: number; savedAt: number; data: GameData }
export interface SaveMeta { schemaVersion: number; updatedAt: number; deviceId: string; revision?: string; contentVersion?: string }
export interface SaveStorage {
  load(): Promise<SaveEnvelope | null>
  save(data: GameData, meta: SaveMeta): Promise<void>
  clear(): Promise<void>
  sync?(remoteRevision?: string): Promise<{ status: 'ok' | 'conflict' | 'offline'; revision?: string }>
}
export function exportSave(data: GameData): string // {format:'starbond-save', appVersion, envelope}
export function importSave(text: string): { ok: true; data: GameData } | { ok: false; error: 'parse' | 'version' | 'invalid' }
```
导入先备份现有档，再走同一 migrate 链；高版本拒绝且不覆盖；`resetSave` 不清备份。

## 立场：修正 / 坚持
- 修正：埋点本地采集提前进 W1（上报端仍后置）；字体治理与 SW 预缓存放宽到 W2 D1；60KB raw 只约束基础 sprites.json，HD 单列；默认单机下不要求收集端点。
- 坚持：`SaveStorage` 最小接口+本地适配器+迁移纯函数进 P0（W1）；快照级 LWW、不字段合并（`sync` 只留签名）；体积硬阈值（首屏 JS ≤125KB gzip 等）；无 migrate 的 `version:1` 无保护。

## F9 排期表决：有保留同意
W1 工程包在 qa+frontend 并行下可成立；但 W1 已满载，W2 又叠引导/数值/美术，回归奖励应移出本期；建议 W1 门只卡 CI 绿+迁移测试+错误兜底+预算 warn，字体/SW 不阻塞 W1。
