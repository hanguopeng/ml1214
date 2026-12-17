// 像素美术渲染：把 sprites.json 中的字符矩阵（及帧动画指令）解码为可缓存的 PNG dataURL
import raw from './sprites.json';
import { expandAnim, SPRITE_ANIM_NAMES, type AnimDef, type SpriteAnimName } from './frames';

interface SpriteAtlas {
  palette: Record<string, string>;
  sprites: Record<string, string[]>;
  anims?: Record<string, AnimDef>;
  icons: Record<string, string[]>;
}

const atlas = raw as unknown as SpriteAtlas;

export const SPRITE_PALETTE = atlas.palette;

const dataUrlCache = new Map<string, string>();
const dimCache = new Map<string, { w: number; h: number }>();
const animCache = new Map<string, Record<SpriteAnimName, string[]>>();

function matrixToDataUrl(rows: string[], scale: number): string {
  const h = rows.length;
  if (h === 0) return '';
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
      const color = atlas.palette[row[x]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  return canvas.toDataURL('image/png');
}

export function hasSprite(speciesId: string): boolean {
  return Array.isArray(atlas.sprites[speciesId]);
}

/** 灵兽像素立绘（默认 4 倍整数放大，保证像素锐利） */
export function spriteDataUrl(speciesId: string, scale = 4): string {
  const key = `${speciesId}@${scale}`;
  const hit = dataUrlCache.get(key);
  if (hit !== undefined) return hit;
  const rows = atlas.sprites[speciesId];
  const url = rows ? matrixToDataUrl(rows, scale) : '';
  dataUrlCache.set(key, url);
  return url;
}

/**
 * 灵兽帧动画（待机 / 攻击 / 受击）的逐帧 dataURL。
 * sprites.json 没有该灵兽的动画描述时，三种动画都回退为单帧立绘。
 */
export function spriteAnimDataUrls(speciesId: string, scale = 4): Record<SpriteAnimName, string[]> {
  const key = `${speciesId}@${scale}`;
  const cached = animCache.get(key);
  if (cached) return cached;
  const base = atlas.sprites[speciesId];
  const def = atlas.anims?.[speciesId];
  const out = {} as Record<SpriteAnimName, string[]>;
  for (const name of SPRITE_ANIM_NAMES) {
    const ops = def?.[name];
    if (!base || !ops || ops.length === 0) {
      out[name] = [spriteDataUrl(speciesId, scale)];
      continue;
    }
    out[name] = expandAnim(base, ops).map((rows) => matrixToDataUrl(rows, scale));
  }
  animCache.set(key, out);
  return out;
}

export function hasIcon(name: string): boolean {
  return Array.isArray(atlas.icons[name]);
}

/** 像素图标（12x12 矩阵，默认 2 倍放大 = 24px） */
export function iconDataUrl(name: string, scale = 2): string {
  const key = `icon:${name}@${scale}`;
  const hit = dataUrlCache.get(key);
  if (hit !== undefined) return hit;
  const rows = atlas.icons[name];
  const url = rows ? matrixToDataUrl(rows, scale) : '';
  dataUrlCache.set(key, url);
  return url;
}

/** 原始像素尺寸（未放大） */
export function spriteDim(speciesId: string): { w: number; h: number } {
  const hit = dimCache.get(speciesId);
  if (hit) return hit;
  const rows = atlas.sprites[speciesId];
  if (!rows) return { w: 16, h: 16 };
  let w = 0;
  for (const r of rows) w = Math.max(w, r.length);
  const dim = { w, h: rows.length };
  dimCache.set(speciesId, dim);
  return dim;
}

export function iconDim(name: string): { w: number; h: number } {
  const rows = atlas.icons[name];
  if (!rows) return { w: 12, h: 12 };
  let w = 0;
  for (const r of rows) w = Math.max(w, r.length);
  return { w, h: rows.length };
}

/** 全部可用图标名（调试 / 校验用） */
export function allIconNames(): string[] {
  return Object.keys(atlas.icons);
}

export function allSpriteIds(): string[] {
  return Object.keys(atlas.sprites);
}

/** 是否具备帧动画数据（调试 / 校验用） */
export function hasAnim(speciesId: string): boolean {
  const def = atlas.anims?.[speciesId];
  return !!def && SPRITE_ANIM_NAMES.every((n) => Array.isArray(def[n]) && def[n].length > 0);
}
