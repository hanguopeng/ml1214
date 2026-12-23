// HD 原型立绘（48×48 画布 / 40×40 安全区 / 2× 整数放大）：按需动态加载 sprites-hd.json，
// 仅用于 HD 原型评估（灵兽详情内的并排对比），不替代战斗内 16~20px 占位立绘。
import type { CSSProperties } from 'react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { SpriteAnimName } from '../art/frames';
import { hdAnimDataUrls, type HdAnimData } from '../art/hd';
import { isPowerSave, subscribePowerSave } from '../game/powerSave';

interface HdSpriteProps {
  speciesId: string;
  /** idle 循环播放；attack / hit 播放一次停在末帧（再次点击由 playToken 重播） */
  anim?: SpriteAnimName;
  /** 变化时重播 attack / hit */
  playToken?: number;
  size?: number;
  className?: string;
  style?: CSSProperties;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function HdSprite({ speciesId, anim = 'idle', playToken = 0, size = 96, className, style }: HdSpriteProps) {
  const [data, setData] = useState<HdAnimData | null>(null);
  const [frame, setFrame] = useState(0);
  const powerSave = useSyncExternalStore(subscribePowerSave, isPowerSave, () => false);

  useEffect(() => {
    let alive = true;
    setData(null);
    void hdAnimDataUrls(speciesId).then((d) => {
      if (alive) setData(d);
    });
    return () => {
      alive = false;
    };
  }, [speciesId]);

  useEffect(() => {
    if (!data) return;
    const { frames, ms } = data[anim];
    if (frames.length === 0) return;
    // 省电模式与系统「减少动态效果」只显示首帧，不启动定时器
    if (frames.length <= 1 || prefersReducedMotion() || powerSave) {
      setFrame(0);
      return;
    }
    if (anim === 'idle') {
      let i = 0;
      setFrame(0);
      let timer = window.setTimeout(function tick() {
        i = (i + 1) % frames.length;
        setFrame(i);
        timer = window.setTimeout(tick, ms[i]);
      }, ms[0]);
      return () => window.clearTimeout(timer);
    }
    let i = 0;
    setFrame(0);
    let timer = window.setTimeout(function step() {
      i += 1;
      if (i < frames.length) {
        setFrame(i);
        timer = window.setTimeout(step, ms[i]);
      }
    }, ms[0]);
    return () => window.clearTimeout(timer);
  }, [data, anim, playToken, powerSave]);

  if (!data) return null;
  const track = data[anim];
  const src = track.frames[Math.min(frame, track.frames.length - 1)] ?? track.frames[0];
  if (!src) return null;
  return (
    <img
      className={`px-img hd-sprite ${className ?? ''}`}
      src={src}
      alt={`${speciesId} HD 原型`}
      draggable={false}
      data-testid="hd-sprite"
      data-anim={anim}
      data-frame={frame}
      style={{ width: size, height: size, objectFit: 'contain', ...style }}
    />
  );
}
