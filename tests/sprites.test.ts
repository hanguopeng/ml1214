import { describe, expect, it } from 'vitest';
import raw from '../src/art/sprites.json';
import { SPECIES_LIST } from '../src/data/species';
import {
  applyPatch,
  expandAnim,
  expandFrame,
  shiftMatrix,
  SPRITE_ANIM_NAMES,
  type AnimDef,
} from '../src/art/frames';

interface Atlas {
  palette: Record<string, string>;
  sprites: Record<string, string[]>;
  anims: Record<string, AnimDef>;
}

const atlas = raw as unknown as Atlas;

function validChars(rows: string[], palette: Record<string, string>): string[] {
  const bad: string[] = [];
  for (const r of rows) {
    for (const ch of r) {
      if (ch !== '.' && !(ch in palette)) bad.push(ch);
    }
  }
  return bad;
}

describe('帧动画数据（待机 / 攻击 / 受击）', () => {
  it('全部灵兽都有合法且至少 2 帧的待机/攻击/受击动画', () => {
    expect(Object.keys(atlas.anims).length).toBe(SPECIES_LIST.length);
    for (const sp of SPECIES_LIST) {
      const def = atlas.anims[sp.id];
      expect(def, `${sp.id} 缺少动画描述`).toBeDefined();
      for (const name of SPRITE_ANIM_NAMES) {
        expect(Array.isArray(def[name]), `${sp.id}.${name} 应为数组`).toBe(true);
        expect(def[name].length, `${sp.id}.${name} 至少 2 帧`).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('帧展开后尺寸与基础立绘一致，且只含调色板字符', () => {
    for (const sp of SPECIES_LIST) {
      const base = atlas.sprites[sp.id];
      const w = base[0].length;
      const h = base.length;
      const def = atlas.anims[sp.id];
      for (const name of SPRITE_ANIM_NAMES) {
        const frames = expandAnim(base, def[name]);
        expect(frames.length).toBe(def[name].length);
        for (const rows of frames) {
          expect(rows.length, `${sp.id}.${name} 高度`).toBe(h);
          for (const r of rows) expect(r.length, `${sp.id}.${name} 宽度`).toBe(w);
          expect(validChars(rows, atlas.palette), `${sp.id}.${name} 含未知颜色字符`).toEqual([]);
        }
      }
    }
  });

  it('补丁完整落在画布内，且只填补透明格不覆盖角色像素', () => {
    for (const sp of SPECIES_LIST) {
      const base = atlas.sprites[sp.id];
      const w = base[0].length;
      const h = base.length;
      const def = atlas.anims[sp.id];
      for (const name of SPRITE_ANIM_NAMES) {
        for (const op of def[name]) {
          if (!op.patch) continue;
          const { x, y, rows } = op.patch;
          const pw = Math.max(...rows.map((r) => r.length));
          expect(x).toBeGreaterThanOrEqual(0);
          expect(y).toBeGreaterThanOrEqual(0);
          expect(x + pw, `${sp.id}.${name} patch 右越界`).toBeLessThanOrEqual(w);
          expect(y + rows.length, `${sp.id}.${name} patch 下越界`).toBeLessThanOrEqual(h);
          expect(validChars(rows, atlas.palette), `${sp.id}.${name} patch 含未知颜色字符`).toEqual([]);
          // 叠加语义：补丁不改变原角色已有像素
          const shifted = shiftMatrix(base, op.dx ?? 0, op.dy ?? 0);
          const merged = applyPatch(shifted, op.patch);
          for (let yy = 0; yy < h; yy++) {
            for (let xx = 0; xx < w; xx++) {
              if (shifted[yy][xx] !== '.') expect(merged[yy][xx]).toBe(shifted[yy][xx]);
            }
          }
        }
      }
    }
  });

  it('三种动画帧与基础立绘存在可见差异（位移 / 补丁生效）', () => {
    for (const sp of SPECIES_LIST) {
      const base = atlas.sprites[sp.id];
      const def = atlas.anims[sp.id];
      for (const name of SPRITE_ANIM_NAMES) {
        const frames = expandAnim(base, def[name]);
        const differs = frames.some((rows) => rows.join('\n') !== base.join('\n'));
        expect(differs, `${sp.id}.${name} 与基础立绘完全相同`).toBe(true);
      }
    }
  });

  it('每只灵兽的攻击关键帧都是专属手绘补丁，25 只互不重复', () => {
    const signatures = new Set<string>();
    for (const sp of SPECIES_LIST) {
      const strike = atlas.anims[sp.id].attack.find((op) => op.patch);
      expect(strike?.patch, `${sp.id} 缺少攻击关键帧补丁`).toBeDefined();
      const rows = strike!.patch!.rows;
      signatures.add(rows.join('/'));
      const pixels = rows.join('').replace(/\./g, '').length;
      expect(pixels, `${sp.id} 攻击关键帧补丁像素过少`).toBeGreaterThanOrEqual(12);
    }
    expect(signatures.size).toBe(SPECIES_LIST.length);
    expect(signatures.has('')).toBe(false);
  });

  it('攻击关键帧在角色轮廓外至少新增 6 个可见像素（不被立绘完全遮挡）', () => {
    for (const sp of SPECIES_LIST) {
      const base = atlas.sprites[sp.id];
      const def = atlas.anims[sp.id];
      const strike = def.attack.find((op) => op.patch);
      expect(strike?.patch, `${sp.id} 缺少攻击关键帧补丁`).toBeDefined();
      const shifted = shiftMatrix(base, strike!.dx ?? 0, strike!.dy ?? 0);
      const merged = applyPatch(shifted, strike!.patch!);
      let added = 0;
      for (let y = 0; y < base.length; y++) {
        for (let x = 0; x < base[y].length; x++) {
          if (shifted[y][x] === '.' && merged[y][x] !== '.') added += 1;
        }
      }
      expect(added, `${sp.id} 攻击关键帧可见像素过少`).toBeGreaterThanOrEqual(6);
    }
  });

  it('动画首尾归位：待机首帧、攻击收招帧与受击末帧都回到基础立绘', () => {
    for (const sp of SPECIES_LIST) {
      const base = atlas.sprites[sp.id].join('\n');
      const def = atlas.anims[sp.id];
      expect(expandFrame(atlas.sprites[sp.id], def.idle[0]).join('\n'), `${sp.id}.idle 首帧`).toBe(base);
      expect(expandFrame(atlas.sprites[sp.id], def.attack[def.attack.length - 1]).join('\n'), `${sp.id}.attack 收招帧`).toBe(base);
      expect(expandFrame(atlas.sprites[sp.id], def.hit[def.hit.length - 1]).join('\n'), `${sp.id}.hit 末帧`).toBe(base);
    }
  });
});

describe('帧展开纯函数', () => {
  const base = ['.....', '..k..', '.....'];

  it('shiftMatrix 按 dx/dy 平移并裁掉越界像素', () => {
    const down = shiftMatrix(base, 0, 1);
    expect(down[2]).toBe('..k..');
    expect(down[1]).toBe('.....');
    expect(down[0]).toBe('.....');
    const right = shiftMatrix(base, 1, 0);
    expect(right[1]).toBe('...k.');
    const up = shiftMatrix(base, 0, -1);
    expect(up[0]).toBe('..k..');
    const upTwice = shiftMatrix(base, 0, -2);
    expect(upTwice.every((r) => r === '.....')).toBe(true); // 越界被裁掉
    const far = shiftMatrix(base, 0, 5);
    expect(far.every((r) => r === '.....')).toBe(true);
  });

  it('applyPatch 只填补透明格，不覆盖已有像素', () => {
    const rows = ['.....', '..k..', '.....'];
    const out = applyPatch(rows, { x: 1, y: 1, rows: ['r.r', '.r.'] });
    expect(out[1]).toBe('.rkr.'); // 中心 k 保留，两侧透明格补 r
    expect(out[2]).toBe('..r..');
  });

  it('expandFrame 先位移再叠加补丁', () => {
    const op = { dy: 1, patch: { x: 3, y: 0, rows: ['y'] } };
    const out = expandFrame(base, op);
    expect(out[2]).toBe('..k..');
    expect(out[0][3]).toBe('y');
  });
});
