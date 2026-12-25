// 像素风通用 UI 组件
import type { CSSProperties, ReactNode } from 'react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { iconDataUrl, spriteAnimDataUrls, spriteDataUrl } from '../art/renderer';
import type { SpriteAnimName } from '../art/frames';
import { playSfx } from '../audio/sfxBridge';
import type { SfxName } from '../audio/sfx';
import { isPowerSave, subscribePowerSave } from '../game/powerSave';
import { ELEMENTS } from '../game/constants';
import type { Element, PixelIconName } from '../game/types';

// ============ 颜色工具 ============

export function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** 生成元素主题的 CSS 变量（--el / --el-soft） */
export function elementVars(element: Element, softAlpha = 0.55): CSSProperties {
  const e = ELEMENTS[element];
  return {
    ['--el' as string]: e.color,
    ['--el-soft' as string]: withAlpha(e.dark, softAlpha),
  } as CSSProperties;
}

// ============ 图像 ============

interface SpriteProps {
  speciesId: string;
  scale?: number;
  size?: number;
  className?: string;
  style?: CSSProperties;
  alt?: string;
  /** 帧动画：idle 循环待机；attack / hit 播放一次后回到待机；不传则保持静态单帧 */
  anim?: SpriteAnimName;
}

const SPRITE_IDLE_MS = 420;
const SPRITE_ATTACK_MS = 95;
const SPRITE_HIT_MS = 100;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** 用字符串哈希错开各灵兽待机起始帧，避免全场同频起伏 */
function spritePhase(id: string, mod: number): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h % mod;
}

export function Sprite({ speciesId, scale = 4, size, className, style, alt, anim }: SpriteProps) {
  const [frame, setFrame] = useState(0);
  const powerSave = useSyncExternalStore(subscribePowerSave, isPowerSave, () => false);
  const urls = anim ? spriteAnimDataUrls(speciesId, scale) : null;
  const list = urls && anim ? urls[anim] : null;

  useEffect(() => {
    if (!anim) {
      setFrame(0);
      return;
    }
    const frames = spriteAnimDataUrls(speciesId, scale)[anim];
    // 省电模式与系统「减少动态效果」都只保留静态首帧，不启动帧循环定时器
    if (frames.length <= 1 || prefersReducedMotion() || powerSave) {
      setFrame(0);
      return;
    }
    let timer = 0;
    let stopped = false;
    const schedule = (fn: () => void, ms: number) => {
      timer = window.setTimeout(() => {
        if (!stopped) fn();
      }, ms);
    };
    const startIdle = (startAt: number) => {
      let i = startAt % frames.length;
      setFrame(i);
      const tick = () => {
        i = (i + 1) % frames.length;
        setFrame(i);
        schedule(tick, SPRITE_IDLE_MS);
      };
      schedule(tick, SPRITE_IDLE_MS);
    };
    if (anim === 'idle') {
      startIdle(spritePhase(speciesId, frames.length));
      return () => {
        stopped = true;
        window.clearTimeout(timer);
      };
    }
    const stepMs = anim === 'hit' ? SPRITE_HIT_MS : SPRITE_ATTACK_MS;
    let i = 0;
    setFrame(0);
    const play = () => {
      i += 1;
      if (i < frames.length) {
        setFrame(i);
        schedule(play, stepMs);
        return;
      }
      startIdle(0);
    };
    schedule(play, stepMs);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [speciesId, scale, anim, powerSave]);

  const src = list ? list[Math.min(frame, list.length - 1)] ?? list[0] : spriteDataUrl(speciesId, scale);
  return (
    <img
      className={`px-img ${className ?? ''}`}
      src={src}
      alt={alt ?? speciesId}
      draggable={false}
      data-anim={anim}
      data-frame={anim ? frame : undefined}
      style={size ? { width: size, height: size, objectFit: 'contain', ...style } : style}
    />
  );
}

interface IconProps {
  name: PixelIconName | string;
  scale?: number;
  size?: number;
  className?: string;
  style?: CSSProperties;
  alt?: string;
}

export function Icon({ name, scale = 2, size, className, style, alt }: IconProps) {
  const src = iconDataUrl(name, scale);
  return (
    <img
      className={`px-img ${className ?? ''}`}
      src={src}
      alt={alt ?? name}
      draggable={false}
      style={size ? { width: size, height: size, ...style } : style}
    />
  );
}

// ============ 按钮 ============

type BtnVariant = 'gold' | 'secondary' | 'blue' | 'green' | 'red' | 'ghost';

interface BtnProps {
  children: ReactNode;
  onClick?: () => void;
  variant?: BtnVariant;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  block?: boolean;
  grow?: boolean;
  disabled?: boolean;
  className?: string;
  sfx?: SfxName | null;
  title?: string;
  testId?: string;
  style?: CSSProperties;
}

export function Btn({
  children,
  onClick,
  variant = 'gold',
  size = 'md',
  block,
  grow,
  disabled,
  className,
  sfx = 'click',
  title,
  testId,
  style,
}: BtnProps) {
  const cls = [
    'btn',
    variant !== 'gold' ? variant : '',
    size !== 'md' ? size : '',
    block ? 'block' : '',
    grow ? 'grow' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <button
      type="button"
      className={cls}
      disabled={disabled}
      title={title}
      data-testid={testId}
      style={style}
      onClick={() => {
        if (disabled) return;
        if (sfx) playSfx(sfx);
        onClick?.();
      }}
    >
      {children}
    </button>
  );
}

// ============ 进度条 ============

interface BarProps {
  value: number;
  max: number;
  kind?: 'gold' | 'hp' | 'exp' | 'enemy-hp' | 'shield';
  thin?: boolean;
  label?: string;
  className?: string;
  low?: boolean;
  crit?: boolean;
}

export function Bar({ value, max, kind = 'gold', thin, label, className, low, crit }: BarProps) {
  const pct = max <= 0 ? 0 : Math.max(0, Math.min(100, (value / max) * 100));
  const cls = ['bar', kind !== 'gold' ? kind : '', thin ? 'thin' : '', low ? 'low' : '', crit ? 'crit' : '', className ?? '']
    .filter(Boolean)
    .join(' ');
  return (
    <div className={cls}>
      <i style={{ width: `${pct}%` }} />
      {label !== undefined && <span>{label}</span>}
    </div>
  );
}

// ============ 星级 / 元素徽章 ============

export function Stars({ count, max = 6, size }: { count: number; max?: number; size?: 'sm' | 'md' | 'lg' }) {
  const cls = ['stars', size === 'lg' ? 'lg' : size === 'sm' ? 'sm' : ''].filter(Boolean).join(' ');
  const items: ReactNode[] = [];
  const total = Math.max(max, count);
  for (let i = 0; i < total; i++) {
    items.push(
      <span key={i} className={i < count ? '' : 'off'}>
        {i < count ? '★' : '☆'}
      </span>
    );
  }
  return (
    <span className={cls} data-lit={count} data-max={total}>
      {items}
    </span>
  );
}

export function ElementBadge({ element, size = 'md' }: { element: Element; size?: 'sm' | 'md' | 'lg' }) {
  const e = ELEMENTS[element];
  const cls = ['el-badge', size === 'lg' ? 'lg' : size === 'sm' ? 'sm' : ''].filter(Boolean).join(' ');
  const px = size === 'lg' ? 18 : size === 'sm' ? 11 : 14;
  return (
    <span
      className={cls}
      title={`${e.name}属性 · ${e.desc}`}
      style={{ background: `linear-gradient(180deg, ${e.color}, ${e.dark})` }}
    >
      <Icon name={e.icon} scale={2} size={px} />
    </span>
  );
}

// ============ 弹窗 ============

interface ModalProps {
  title: ReactNode;
  onClose?: () => void;
  children: ReactNode;
  footer?: ReactNode;
  center?: boolean;
  headExtra?: ReactNode;
  testId?: string;
}

export function Modal({ title, onClose, children, footer, center, headExtra, testId }: ModalProps) {
  useEffect(() => {
    if (!onClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className={`modal-mask ${center ? 'center' : ''}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && onClose) {
          playSfx('cancel');
          onClose();
        }
      }}
    >
      <div className={`modal ${center ? 'center' : ''}`} role="dialog" aria-modal="true" data-testid={testId}>
        <div className="modal-head">
          <div className="modal-title">{title}</div>
          {headExtra}
          {onClose && (
            <button
              type="button"
              className="x-btn"
              onClick={() => {
                playSfx('cancel');
                onClose();
              }}
              aria-label="关闭"
              data-testid="modal-close"
            >
              <Icon name="close" size={16} />
            </button>
          )}
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

// ============ 其它 ============

export function SectionHead({ title, more, onMore }: { title: string; more?: string; onMore?: () => void }) {
  return (
    <div className="section-head">
      <span>{title}</span>
      {more && (
        <span className="more" onClick={onMore}>
          {more} ›
        </span>
      )}
    </div>
  );
}

export function Toggle({ on, onChange, testId }: { on: boolean; onChange: (v: boolean) => void; testId?: string }) {
  return (
    <button
      type="button"
      className={`toggle ${on ? 'on' : ''}`}
      role="switch"
      aria-checked={on}
      data-testid={testId}
      onClick={() => {
        playSfx('click');
        onChange(!on);
      }}
    />
  );
}

export function Tag({
  children,
  color = 'dark',
  className,
}: {
  children: ReactNode;
  color?: 'gold' | 'green' | 'red' | 'blue' | 'purple' | 'dark';
  className?: string;
}) {
  return <span className={`tag ${color} ${className ?? ''}`}>{children}</span>;
}
