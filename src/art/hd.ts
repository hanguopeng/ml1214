// HD 原型（48×48，40×40 安全区）数据加载与渲染：sprites-hd.json 走动态 import，独立懒加载 chunk，
// 不进入首屏、不影响战斗内现行 16~20px 占位立绘（见 docs/W4_ART_GATE.md）。
import { expandAnim, SPRITE_ANIM_NAMES, type FrameOp, type SpriteAnimName } from './frames';

export interface HdAnimDef {
  idle?: FrameOp[];
  attack?: FrameOp[];
  hit?: FrameOp[];
}

export interface HdAtlas {
  version: number;
  /** 画布边长（px，逻辑像素） */
  size: number;
  /** 安全区边长（px，逻辑像素）：可见像素应落在画布居中的 safe×safe 区域内 */
  safe: number;
  palette: Record<string, string>;
  sprites: Record<string, string[]>;
  anims?: Record<string, HdAnimDef>;
}

export interface HdAnimTrack {
  frames: string[];
  ms: number[];
}

export type HdAnimData = {
  size: number;
  safe: number;
} & Record<SpriteAnimName, HdAnimTrack>;

/** 48×48 画布按 2× 整数放大显示为 96px，其中 40×40 安全区实际画面 80px */
export const HD_DISPLAY_SCALE = 2;
export const HD_DEFAULT_FRAME_MS: Record<SpriteAnimName, number> = { idle: 360, attack: 110, hit: 100 };
/** 已有 HD 原型的灵兽（目前仅九尾天狐试点） */
export const HD_PROTOTYPE_IDS = ['jiuwei'];

let atlasPromise: Promise<HdAtlas | null> | null = null;

export function loadHdAtlas(): Promise<HdAtlas | null> {
  if (!atlasPromise) {
    atlasPromise = import('./sprites-hd.json')
      .then((m) => ((m as { default?: unknown }).default ?? m) as unknown as HdAtlas)
      .catch(() => null);
  }
  return atlasPromise;
}

function matrixToDataUrl(rows: string[], palette: Record<string, string>, scale: number): string {
  const h = rows.length;
  if (h === 0 || typeof document === 'undefined') return '';
  let w = 0;
  for (const r of rows) w = Math.max(w, r.length);
  const canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const color = palette[row[x]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  return canvas.toDataURL('image/png');
}

const animCache = new Map<string, Promise<HdAnimData | null>>();

/** 读取某只灵兽的 HD 原型逐帧 dataURL 与每帧时长；无原型时返回 null */
export function hdAnimDataUrls(speciesId: string, scale = HD_DISPLAY_SCALE): Promise<HdAnimData | null> {
  const key = `${speciesId}@${scale}`;
  const hit = animCache.get(key);
  if (hit) return hit;
  const p = loadHdAtlas().then((atlas) => {
    const base = atlas?.sprites?.[speciesId];
    const def = atlas?.anims?.[speciesId];
    if (!atlas || !base || !def) return null;
    const out = { size: atlas.size, safe: atlas.safe } as HdAnimData;
    for (const name of SPRITE_ANIM_NAMES) {
      const ops = def[name];
      if (!ops || ops.length === 0) return null;
      out[name] = {
        frames: expandAnim(base, ops).map((rows) => matrixToDataUrl(rows, atlas.palette, scale)),
        ms: ops.map((op) => op.ms ?? HD_DEFAULT_FRAME_MS[name]),
      };
    }
    return out;
  });
  animCache.set(key, p);
  return p;
}

/** 评估用 HD 原型预览开关：仅当 URL 带 ?hd=1 或本地标记开启时显示，不暴露给正式玩家 */
export function isHdPreviewEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const q = new URLSearchParams(window.location.search);
    if (q.get('hd') === '1') return true;
    return window.localStorage.getItem('starbond-hd-proto') === '1';
  } catch {
    return false;
  }
}
