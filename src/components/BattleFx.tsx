// 战斗技能特效层：纯 DOM + CSS 动画驱动，无外部素材
// 设计原则：属性（火/水/风/光/暗）决定视觉语言与配色，技能图标只决定「形态」：
//   melee 近战斩击 / ranged 远程弹道+命中 / blast 爆炸 / support 治疗护盾增益减益
import type { CSSProperties, ReactElement } from 'react';
import { ELEMENTS } from '../game/constants';
import type { Element, SkillIcon } from '../game/types';

export type FxShape =
  | 'cast'
  | 'orb'
  | 'melee'
  | 'boom'
  | 'impact'
  | 'heal'
  | 'shield'
  | 'buff'
  | 'debuff'
  | 'flash'
  | 'death'
  | 'extra';

/** 技能形态：由技能图标推导 */
export type FxRole = 'melee' | 'ranged' | 'blast' | 'support';

export interface FxItem {
  id: number;
  shape: FxShape;
  element: Element;
  /** 相对战场容器的坐标 */
  x: number;
  y: number;
  dx: number;
  dy: number;
  dist: number;
  angle: number;
  c: string;
  c2: string;
  cd: string;
  delay: number;
  dur: number;
  big: boolean;
  seed: number;
}

export interface FxSpec {
  shape: FxShape;
  element: Element;
  x: number;
  y: number;
  dx?: number;
  dy?: number;
  dist?: number;
  angle?: number;
  delay?: number;
  dur?: number;
  big?: boolean;
  seed?: number;
}

const ICON_ROLE: Record<string, FxRole> = {
  claw: 'melee',
  sword: 'melee',
  boom: 'blast',
  heal: 'support',
  song: 'support',
  shield: 'support',
  buff: 'support',
  debuff: 'support',
};

/** 图标 → 技能形态（未列出的远程法术类默认 ranged） */
export function iconRole(icon: SkillIcon | string): FxRole {
  return ICON_ROLE[icon] ?? 'ranged';
}

/** 特效配色：伤害类用属性色，辅助类用语义色（绿/青/粉），额外回合用金色 */
export function fxPalette(shape: FxShape, element: Element): { c: string; c2: string; cd: string } {
  const e = ELEMENTS[element];
  switch (shape) {
    case 'heal':
      return { c: '#5fe08e', c2: '#d6ffe4', cd: '#1f7a4a' };
    case 'shield':
      return { c: '#7fdcff', c2: '#e4f9ff', cd: '#2a6ea8' };
    case 'buff':
      return { c: '#86ffb0', c2: '#e8fff0', cd: '#2a8a4f' };
    case 'debuff':
      return { c: '#ff7aa8', c2: '#ffd6e4', cd: '#8a2a55' };
    case 'death':
      return { c: '#9a8fc0', c2: '#d9d2f2', cd: '#2a1c44' };
    case 'extra':
      return { c: '#ffd75e', c2: '#fff3c4', cd: '#b47a1e' };
    default:
      return { c: e.color, c2: e.light, cd: e.dark };
  }
}

export function makeFx(id: number, spec: FxSpec): FxItem {
  const pal = fxPalette(spec.shape, spec.element);
  return {
    id,
    shape: spec.shape,
    element: spec.element,
    x: spec.x,
    y: spec.y,
    dx: spec.dx ?? 0,
    dy: spec.dy ?? 0,
    dist: spec.dist ?? 0,
    angle: spec.angle ?? 0,
    c: pal.c,
    c2: pal.c2,
    cd: pal.cd,
    delay: spec.delay ?? 0,
    dur: spec.dur ?? 420,
    big: spec.big ?? false,
    seed: spec.seed ?? id * 7 + 3,
  };
}

/** 稳定伪随机，保证每次粒子分布一致且无闪烁 */
function rnd(seed: number, i: number): number {
  const x = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function vars(extra: Record<string, string | number>): CSSProperties {
  return extra as CSSProperties;
}

function sparks(it: FxItem, count: number, radius: number): ReactElement[] {
  const els: ReactElement[] = [];
  for (let i = 0; i < count; i++) {
    const a = (360 / count) * i + (rnd(it.seed, i) - 0.5) * 30;
    const d = radius * (0.7 + rnd(it.seed, i + 40) * 0.6);
    els.push(
      <i
        key={`sp${i}`}
        className="fx-spark"
        style={vars({
          '--a': `${a.toFixed(1)}deg`,
          '--d': `${d.toFixed(1)}px`,
          animationDelay: `calc(var(--delay) + ${i * 16}ms)`,
        })}
      />
    );
  }
  return els;
}

/**
 * 属性专属粒子：这是「一眼看出属性」的核心
 * 火：上升火团 + 火星 / 水：涟漪 + 水珠 + 气泡 / 风：风弧 + 叶片 / 光：射线 + 星芒 / 暗：黑烟 + 暗刺
 */
function elementParts(it: FxItem, ctx: 'cast' | 'impact' | 'melee'): ReactElement[] {
  const els: ReactElement[] = [];
  const { seed, element, big } = it;
  const k = big ? 1.2 : 1;
  switch (element) {
    case 'fire': {
      const count = ctx === 'cast' ? 5 : 7;
      for (let i = 0; i < count; i++) {
        const fx = (rnd(seed, i) - 0.5) * (ctx === 'cast' ? 44 : 62) * k;
        const fh = (18 + rnd(seed, i + 9) * 28) * k;
        els.push(
          <i
            key={`fl${i}`}
            className="fx-flame"
            style={vars({
              '--fx': `${fx.toFixed(1)}px`,
              '--fh': `${fh.toFixed(1)}px`,
              animationDelay: `calc(var(--delay) + ${i * 34}ms)`,
            })}
          />
        );
      }
      for (let i = 0; i < 5; i++) {
        const fx = (rnd(seed, i + 20) - 0.5) * 54 * k;
        els.push(
          <i
            key={`em${i}`}
            className="fx-ember"
            style={vars({
              '--fx': `${fx.toFixed(1)}px`,
              animationDelay: `calc(var(--delay) + ${i * 46}ms)`,
            })}
          />
        );
      }
      break;
    }
    case 'water': {
      els.push(
        <i key="rip1" className="fx-ripple" />,
        <i key="rip2" className="fx-ripple r2" />
      );
      for (let i = 0; i < 7; i++) {
        const a = (360 / 7) * i + (rnd(seed, i) - 0.5) * 24;
        const d = (26 + rnd(seed, i + 7) * 28) * k;
        els.push(
          <i
            key={`dr${i}`}
            className="fx-drop"
            style={vars({
              '--a': `${a.toFixed(1)}deg`,
              '--d': `${d.toFixed(1)}px`,
              animationDelay: `calc(var(--delay) + ${i * 22}ms)`,
            })}
          />
        );
      }
      for (let i = 0; i < 5; i++) {
        const fx = (rnd(seed, i + 30) - 0.5) * 42 * k;
        els.push(
          <i
            key={`bu${i}`}
            className="fx-bubble"
            style={vars({
              '--fx': `${fx.toFixed(1)}px`,
              animationDelay: `calc(var(--delay) + ${i * 66}ms)`,
            })}
          />
        );
      }
      break;
    }
    case 'wind': {
      for (let i = 0; i < 3; i++) {
        els.push(
          <i
            key={`gu${i}`}
            className="fx-gust"
            style={vars({
              '--a': `${i * 120 - 40}deg`,
              animationDelay: `calc(var(--delay) + ${i * 44}ms)`,
            })}
          />
        );
      }
      for (let i = 0; i < 6; i++) {
        const a = (360 / 6) * i + (rnd(seed, i) - 0.5) * 30;
        const d = (24 + rnd(seed, i + 5) * 28) * k;
        els.push(
          <i
            key={`lf${i}`}
            className="fx-leaf"
            style={vars({
              '--a': `${a.toFixed(1)}deg`,
              '--d': `${d.toFixed(1)}px`,
              animationDelay: `calc(var(--delay) + ${i * 26}ms)`,
            })}
          />
        );
      }
      break;
    }
    case 'light': {
      const rays = ctx === 'cast' ? 6 : 8;
      for (let i = 0; i < rays; i++) {
        const a = (360 / rays) * i + (rnd(seed, i) - 0.5) * 10;
        const sy = (0.85 + rnd(seed, i + 3) * 0.5) * k;
        els.push(
          <i
            key={`ray${i}`}
            className="fx-ray"
            style={vars({
              '--a': `${a.toFixed(1)}deg`,
              '--sy': sy.toFixed(2),
              animationDelay: `calc(var(--delay) + ${i * 14}ms)`,
            })}
          />
        );
      }
      for (let i = 0; i < 4; i++) {
        const fx = (rnd(seed, i + 11) - 0.5) * 54;
        const fy = (rnd(seed, i + 21) - 0.5) * 46;
        els.push(
          <i
            key={`tw${i}`}
            className="fx-twinkle"
            style={vars({
              '--fx': `${fx.toFixed(1)}px`,
              '--fy': `${fy.toFixed(1)}px`,
              animationDelay: `calc(var(--delay) + ${i * 48}ms)`,
            })}
          />
        );
      }
      break;
    }
    case 'dark': {
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + rnd(seed, i) * 0.9;
        els.push(
          <i
            key={`sm${i}`}
            className="fx-smoke dark"
            style={vars({
              '--fx': `${(Math.cos(a) * 24 * k).toFixed(1)}px`,
              '--fy': `${(Math.sin(a) * 20 * k).toFixed(1)}px`,
              animationDelay: `calc(var(--delay) + ${i * 34}ms)`,
            })}
          />
        );
      }
      for (let i = 0; i < 6; i++) {
        const a = (360 / 6) * i + (rnd(seed, i + 13) - 0.5) * 26;
        const d = (28 + rnd(seed, i + 17) * 24) * k;
        els.push(
          <i
            key={`sd${i}`}
            className="fx-shadow"
            style={vars({
              '--a': `${a.toFixed(1)}deg`,
              '--d': `${d.toFixed(1)}px`,
              animationDelay: `calc(var(--delay) + ${i * 20}ms)`,
            })}
          />
        );
      }
      break;
    }
  }
  return els;
}

/** 爆炸流派：冲击波 + 烟雾（属性粒子由 elementParts 补充） */
function blastParts(it: FxItem): ReactElement[] {
  const els: ReactElement[] = [<i key="b1" className="fx-blast" />];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + rnd(it.seed, i) * 0.8;
    els.push(
      <i
        key={`bs${i}`}
        className={`fx-smoke${it.element === 'dark' ? ' dark' : ''}`}
        style={vars({
          '--fx': `${(Math.cos(a) * 30).toFixed(1)}px`,
          '--fy': `${(Math.sin(a) * 24).toFixed(1)}px`,
          animationDelay: `calc(var(--delay) + ${i * 30}ms)`,
        })}
      />
    );
  }
  return els;
}

/** 远程弹道：按属性附加不同形态（火=火焰尾焰 / 水=水波环 / 风=旋刃 / 光=十字星芒 / 暗=暗紫光环） */
function orbParts(it: FxItem): ReactElement[] {
  switch (it.element) {
    case 'fire':
      return [<i key="oh" className="fx-orb-halo hot" />];
    case 'water':
      return [<i key="or" className="fx-orb-ripple" />];
    case 'wind':
      return [<i key="os1" className="fx-orb-spin" />, <i key="os2" className="fx-orb-spin alt" />];
    case 'light':
      return [<i key="oh" className="fx-orb-halo" />, <i key="oc" className="fx-orb-cross" />];
    case 'dark':
      return [<i key="oa" className="fx-orb-aura" />];
    default:
      return [];
  }
}

function renderFx(it: FxItem): ReactElement {
  const base = {
    left: it.x,
    top: it.y,
    '--c': it.c,
    '--c2': it.c2,
    '--cd': it.cd,
    '--delay': `${it.delay}ms`,
    '--dur': `${it.dur}ms`,
  } as CSSProperties;
  const cls = `fx fx-${it.shape} el-${it.element}${it.big ? ' big' : ''}`;

  switch (it.shape) {
    case 'flash':
      return (
        <div
          key={it.id}
          className={`fx-flash el-${it.element}${it.big ? ' big' : ''}`}
          style={vars({
            '--c': it.c,
            '--c2': it.c2,
            '--delay': `${it.delay}ms`,
            '--dur': `${it.dur}ms`,
          })}
        />
      );
    case 'cast':
    case 'extra':
      return (
        <div key={it.id} className={cls} style={base}>
          <i className="fx-glow" />
          <i className="fx-ring r1" />
          <i className="fx-ring r2" />
          <i className="fx-rune" />
          {it.shape === 'cast' && elementParts(it, 'cast')}
          {sparks(it, 5, 36)}
        </div>
      );
    case 'orb':
      return (
        <div
          key={it.id}
          className={cls}
          style={vars({
            ...(base as Record<string, string | number>),
            '--dx': `${it.dx}px`,
            '--dy': `${it.dy}px`,
            '--ang': `${it.angle}deg`,
            '--len': `${it.dist}px`,
          })}
        >
          <i className="fx-streak" />
          <i className="fx-orb-glow" />
          {orbParts(it)}
          {[0, 1, 2, 3].map((i) => (
            <i
              key={i}
              className="fx-orb-trail"
              style={vars({ animationDelay: `calc(var(--delay) + ${(i + 1) * 32}ms)` })}
            />
          ))}
          <i className="fx-orb-core" />
        </div>
      );
    case 'melee':
      return (
        <div key={it.id} className={cls} style={base}>
          <i className="fx-star" />
          <i className="fx-ring r1" />
          <i className="fx-slash s1" />
          <i className="fx-slash s2" />
          {it.big && <i className="fx-slash s3" />}
          {elementParts(it, 'melee')}
          {sparks(it, 5, 30)}
        </div>
      );
    case 'boom':
      return (
        <div key={it.id} className={cls} style={base}>
          <i className="fx-star" />
          <i className="fx-core" />
          <i className="fx-ring r1" />
          {it.big && <i className="fx-ring r2" />}
          {blastParts(it)}
          {elementParts(it, 'impact')}
          {sparks(it, it.big ? 10 : 7, it.big ? 48 : 34)}
        </div>
      );
    case 'impact':
      return (
        <div key={it.id} className={cls} style={base}>
          <i className="fx-star" />
          <i className="fx-core" />
          <i className="fx-ring r1" />
          {it.big && <i className="fx-ring r2" />}
          {elementParts(it, 'impact')}
          {sparks(it, it.big ? 10 : 6, it.big ? 48 : 32)}
        </div>
      );
    case 'heal':
      return (
        <div key={it.id} className={cls} style={base}>
          <i className="fx-glow" />
          <i className="fx-ring r1" />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <i
              key={i}
              className="fx-plus"
              style={vars({
                '--fx': `${((rnd(it.seed, i) - 0.5) * 46).toFixed(1)}px`,
                animationDelay: `calc(var(--delay) + ${i * 70}ms)`,
              })}
            />
          ))}
        </div>
      );
    case 'shield':
      return (
        <div key={it.id} className={cls} style={base}>
          <i className="fx-hex" />
          <i className="fx-hex inner" />
          <i className="fx-ring r1" />
        </div>
      );
    case 'buff':
    case 'debuff':
      return (
        <div key={it.id} className={cls} style={base}>
          <i className="fx-ring r1" />
          {[-1, 0, 1].map((n) => (
            <i
              key={n}
              className={`fx-chev${it.shape === 'debuff' ? ' down' : ''}`}
              style={vars({
                '--fx': `${n * 18}px`,
                animationDelay: `calc(var(--delay) + ${(n + 1) * 60}ms)`,
              })}
            />
          ))}
        </div>
      );
    case 'death':
      return (
        <div key={it.id} className={cls} style={base}>
          <i className="fx-ring r1" />
          {[0, 1, 2, 3, 4].map((i) => {
            const a = (i / 5) * Math.PI * 2 + rnd(it.seed, i) * 0.8;
            return (
              <i
                key={i}
                className="fx-smoke dark"
                style={vars({
                  '--fx': `${(Math.cos(a) * 20).toFixed(1)}px`,
                  '--fy': `${(Math.sin(a) * 16).toFixed(1)}px`,
                  animationDelay: `calc(var(--delay) + ${i * 26}ms)`,
                })}
              />
            );
          })}
        </div>
      );
    default:
      return (
        <div key={it.id} className={cls} style={base}>
          <i className="fx-ring r1" />
        </div>
      );
  }
}

export function BattleFxLayer({ items }: { items: FxItem[] }) {
  return (
    <div className="fx-layer" aria-hidden="true">
      {items.map(renderFx)}
    </div>
  );
}
