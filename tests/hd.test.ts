import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import hdRaw from '../src/art/sprites-hd.json';
import baseRaw from '../src/art/sprites.json';
import { applyOver, expandAnim, expandFrame, shiftMatrix, type AnimDef, type FrameOp } from '../src/art/frames';
import { HD_DEFAULT_FRAME_MS, HD_DISPLAY_SCALE, HD_PROTOTYPE_IDS, hdAnimDataUrls, loadHdAtlas, type HdAtlas } from '../src/art/hd';

const hd = hdRaw as unknown as HdAtlas;
const base = baseRaw as unknown as { sprites: Record<string, string[]>; anims: Record<string, AnimDef> };

function validChars(rows: string[], palette: Record<string, string>): string[] {
  const bad: string[] = [];
  for (const r of rows) {
    for (const ch of r) {
      if (ch !== '.' && !(ch in palette)) bad.push(ch);
    }
  }
  return bad;
}

describe('FrameOp.over（覆盖补丁）与帧时长', () => {
  const rows = ['.....', '..k..', '.....'];

  it('applyOver 用非透明像素覆盖已有像素，"." 不擦除原像素', () => {
    const out = applyOver(rows, { x: 1, y: 1, rows: ['r.r', '.r.'] });
    expect(out[1]).toBe('.rkr.'); // 中心 k 被覆盖为 r；左右补 r
    expect(out[2]).toBe('..r..');
    // '.' 不擦除：补丁里的 '.' 位置保留原像素
    const keep = applyOver(['abc', 'def'], { x: 0, y: 0, rows: ['...', 'x..'] });
    expect(keep[0]).toBe('abc');
    expect(keep[1]).toBe('xef');
  });

  it('expandFrame 顺序：位移 → patch（只补透明格）→ over（覆盖）', () => {
    const op: FrameOp = {
      dx: 1,
      patch: { x: 0, y: 1, rows: ['y'] },
      over: { x: 3, y: 1, rows: ['r'] },
      ms: 120,
    };
    const out = expandFrame(rows, op);
    // 原 k 平移到 x=3 后被 over 覆盖为 r；patch 在 x=0 补 y（只补透明格）
    expect(out[1]).toBe('y..r.');
    expect(op.ms).toBe(120);
  });

  it('applyOver / expandFrame 不修改输入矩阵', () => {
    const src = ['..k..', '.....'];
    const snap = src.join('\n');
    applyOver(src, { x: 0, y: 0, rows: ['rr'] });
    expandFrame(src, { dx: 1, over: { x: 0, y: 0, rows: ['rr'] } });
    expect(src.join('\n')).toBe(snap);
  });
});

describe('HD 原型数据（九尾天狐 48×48，40×40 安全区）', () => {
  it('画布 48×48、安全区 40，基础立绘可见像素全部落在安全区内', () => {
    expect(hd.size).toBe(48);
    expect(hd.safe).toBe(40);
    const baseRows = hd.sprites.jiuwei;
    expect(baseRows.length).toBe(48);
    for (const r of baseRows) expect(r.length).toBe(48);
    expect(validChars(baseRows, hd.palette)).toEqual([]);
    let visible = 0;
    for (let y = 0; y < 48; y++) {
      for (let x = 0; x < 48; x++) {
        if (baseRows[y][x] === '.') continue;
        visible += 1;
        expect(x >= 4 && x <= 43 && y >= 4 && y <= 43, `像素 (${x},${y}) 越出 40×40 安全区`).toBe(true);
      }
    }
    expect(visible).toBeGreaterThan(200);
  });

  it('九尾天狐有 待机 4 帧 / 攻击 3 帧 / 受击 2 帧，每帧 48×48 且颜色合法', () => {
    const def = hd.anims?.jiuwei;
    expect(def).toBeDefined();
    expect(def!.idle?.length).toBe(4);
    expect(def!.attack?.length).toBe(3);
    expect(def!.hit?.length).toBe(2);
    const baseRows = hd.sprites.jiuwei;
    for (const name of ['idle', 'attack', 'hit'] as const) {
      const ops = def![name]!;
      const frames = expandAnim(baseRows, ops);
      expect(frames.length).toBe(ops.length);
      for (const rows of frames) {
        expect(rows.length).toBe(48);
        for (const r of rows) expect(r.length).toBe(48);
        expect(validChars(rows, hd.palette)).toEqual([]);
      }
      for (const op of ops) {
        for (const key of ['patch', 'over'] as const) {
          const p = op[key];
          if (!p) continue;
          const pw = Math.max(...p.rows.map((r) => r.length));
          expect(p.x).toBeGreaterThanOrEqual(0);
          expect(p.y).toBeGreaterThanOrEqual(0);
          expect(p.x + pw).toBeLessThanOrEqual(48);
          expect(p.y + p.rows.length).toBeLessThanOrEqual(48);
          expect(validChars(p.rows, hd.palette)).toEqual([]);
        }
      }
    }
  });

  it('动画首尾归位（待机首帧 / 攻击收招 / 受击末帧回到基础立绘），且各动画存在可见差异', () => {
    const baseRows = hd.sprites.jiuwei;
    const baseKey = baseRows.join('\n');
    const def = hd.anims!.jiuwei!;
    expect(expandFrame(baseRows, def.idle![0]).join('\n')).toBe(baseKey);
    expect(expandFrame(baseRows, def.attack![def.attack!.length - 1]).join('\n')).toBe(baseKey);
    expect(expandFrame(baseRows, def.hit![def.hit!.length - 1]).join('\n')).toBe(baseKey);
    for (const name of ['idle', 'attack', 'hit'] as const) {
      const frames = expandAnim(baseRows, def[name]!);
      expect(frames.some((rows) => rows.join('\n') !== baseKey), `${name} 与基础立绘无差异`).toBe(true);
    }
  });

  it('攻击命中帧用 over 绘制火焰扇，受击帧用 over 绘制星芒，且确实覆盖了原有像素', () => {
    const baseRows = hd.sprites.jiuwei;
    const def = hd.anims!.jiuwei!;
    const strike = def.attack!.find((op) => op.over);
    expect(strike?.over).toBeDefined();
    const flash = def.hit!.find((op) => op.over);
    expect(flash?.over).toBeDefined();
    // over 补丁至少覆盖了一处原有非透明像素（否则只是 additive patch）
    for (const op of [strike!, flash!]) {
      const shifted = shiftMatrix(baseRows, op.dx ?? 0, op.dy ?? 0);
      let overwritten = 0;
      const p = op.over!;
      for (let py = 0; py < p.rows.length; py++) {
        for (let px = 0; px < p.rows[py].length; px++) {
          if (p.rows[py][px] === '.') continue;
          const x = p.x + px;
          const y = p.y + py;
          if (shifted[y]?.[x] && shifted[y][x] !== '.') overwritten += 1;
        }
      }
      expect(overwritten, 'over 补丁未覆盖任何原有像素').toBeGreaterThan(0);
    }
  });

  it('每帧带毫秒时长（idle 4 / attack 3 / hit 2），缺省值符合默认表', () => {
    const def = hd.anims!.jiuwei!;
    expect(def.idle!.map((op) => op.ms)).toEqual([380, 360, 340, 360]);
    expect(def.attack!.every((op) => typeof op.ms === 'number' && op.ms > 0)).toBe(true);
    expect(def.hit!.every((op) => typeof op.ms === 'number' && op.ms > 0)).toBe(true);
    expect(HD_DEFAULT_FRAME_MS.idle).toBeGreaterThan(0);
    expect(HD_DEFAULT_FRAME_MS.attack).toBeGreaterThan(0);
    expect(HD_DEFAULT_FRAME_MS.hit).toBeGreaterThan(0);
  });

  it('sprites-hd.json 原始体积 ≤ 80 KB，且只包含九尾天狐试点（不影响其他灵兽）', () => {
    const p = path.join(process.cwd(), 'src', 'art', 'sprites-hd.json');
    const kb = fs.statSync(p).size / 1024;
    expect(kb).toBeLessThanOrEqual(80);
    expect(Object.keys(hd.sprites)).toEqual(['jiuwei']);
    expect(HD_PROTOTYPE_IDS).toEqual(['jiuwei']);
    expect(HD_DISPLAY_SCALE).toBe(2); // 48 × 2 = 96px 画布，40×40 安全区 → 80px
    // 基础 sprites.json 仍保持 29 只 20px 占位立绘（生产默认不变）
    expect(Object.keys(base.sprites).length).toBe(29);
    expect(base.sprites.jiuwei.length).toBe(20);
  });

  it('hdAnimDataUrls：九尾天狐返回 4/3/2 帧与时长，未知灵兽返回 null', async () => {
    const data = await hdAnimDataUrls('jiuwei');
    expect(data).not.toBeNull();
    expect(data!.size).toBe(48);
    expect(data!.safe).toBe(40);
    expect(data!.idle.frames.length).toBe(4);
    expect(data!.attack.frames.length).toBe(3);
    expect(data!.hit.frames.length).toBe(2);
    expect(data!.idle.ms).toEqual([380, 360, 340, 360]);
    // node 环境无 canvas：帧 dataURL 为空字符串，但帧数组长度与时长正常
    expect(data!.attack.frames.every((f) => typeof f === 'string')).toBe(true);
    expect(await hdAnimDataUrls('chiyan')).toBeNull();
    const atlas = await loadHdAtlas();
    expect(atlas?.size).toBe(48);
  });
});
