// 帧动画数据模型与纯函数展开：把 sprites.json 中的「基础矩阵 + 变换指令」还原为逐帧像素矩阵
// 纯函数、不依赖 DOM，可被 renderer（canvas 解码）与单元测试共用

export type SpriteAnimName = 'idle' | 'attack' | 'hit';

export const SPRITE_ANIM_NAMES: SpriteAnimName[] = ['idle', 'attack', 'hit'];

export interface FramePatch {
  x: number;
  y: number;
  rows: string[];
}

export interface FrameOp {
  /** 水平位移（正数向右） */
  dx?: number;
  /** 垂直位移（正数向下） */
  dy?: number;
  /** 手绘像素补丁：只填补角色轮廓外的透明格，不覆盖已有像素 */
  patch?: FramePatch;
  /** 覆盖补丁（HD 原型）：非 '.' 像素直接覆盖已有像素，用于重画关键帧 / 火焰扇 / 受击星芒 */
  over?: FramePatch;
  /** 帧时长（毫秒，可选；未填时按动画类型使用默认时长） */
  ms?: number;
}

export interface AnimDef {
  idle: FrameOp[];
  attack: FrameOp[];
  hit: FrameOp[];
}

/** 平移像素矩阵，越界像素裁掉，空出的位置补 '.' */
export function shiftMatrix(rows: string[], dx = 0, dy = 0): string[] {
  const h = rows.length;
  if (h === 0) return [];
  let w = 0;
  for (const r of rows) w = Math.max(w, r.length);
  if (dx === 0 && dy === 0) return rows.map((r) => r.padEnd(w, '.'));
  const out: string[] = [];
  for (let y = 0; y < h; y++) {
    const sy = y - dy;
    if (sy < 0 || sy >= h) {
      out.push('.'.repeat(w));
      continue;
    }
    const row = rows[sy].padEnd(w, '.');
    if (dx > 0) out.push('.'.repeat(Math.min(dx, w)) + row.slice(0, Math.max(0, w - dx)));
    else if (dx < 0) out.push(row.slice(Math.min(-dx, w)) + '.'.repeat(Math.min(-dx, w)));
    else out.push(row);
  }
  return out;
}

/** 叠加补丁：非 '.' 像素仅写入透明格（加法叠加），保持角色轮廓完整 */
export function applyPatch(rows: string[], patch: FramePatch): string[] {
  if (rows.length === 0) return rows;
  const grid = rows.map((r) => r.split(''));
  const h = grid.length;
  for (let py = 0; py < patch.rows.length; py++) {
    const y = patch.y + py;
    if (y < 0 || y >= h) continue;
    const prow = patch.rows[py];
    for (let px = 0; px < prow.length; px++) {
      const ch = prow[px];
      if (ch === '.') continue;
      const x = patch.x + px;
      if (x < 0 || x >= grid[y].length) continue;
      if (grid[y][x] === '.') grid[y][x] = ch;
    }
  }
  return grid.map((r) => r.join(''));
}

/** 覆盖补丁：非 '.' 像素直接覆盖已有像素（'.' 不擦除原像素），用于 HD 关键帧重画 */
export function applyOver(rows: string[], patch: FramePatch): string[] {
  if (rows.length === 0) return rows;
  const grid = rows.map((r) => r.split(''));
  const h = grid.length;
  for (let py = 0; py < patch.rows.length; py++) {
    const y = patch.y + py;
    if (y < 0 || y >= h) continue;
    const prow = patch.rows[py];
    for (let px = 0; px < prow.length; px++) {
      const ch = prow[px];
      if (ch === '.') continue;
      const x = patch.x + px;
      if (x < 0 || x >= grid[y].length) continue;
      grid[y][x] = ch;
    }
  }
  return grid.map((r) => r.join(''));
}

/** 把单帧指令展开为像素矩阵：位移 → patch（只补透明格）→ over（覆盖） */
export function expandFrame(base: string[], op: FrameOp): string[] {
  let rows = shiftMatrix(base, op.dx ?? 0, op.dy ?? 0);
  if (op.patch) rows = applyPatch(rows, op.patch);
  if (op.over) rows = applyOver(rows, op.over);
  return rows;
}

/** 展开整套动画帧 */
export function expandAnim(base: string[], ops: FrameOp[]): string[][] {
  return ops.map((op) => expandFrame(base, op));
}
