import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Btn, Icon, Sprite, Stars, elementVars } from '../components/ui';
import { RewardList } from '../components/RewardList';
import { BattleFxLayer, iconRole, makeFx } from '../components/BattleFx';
import type { FxItem, FxRole, FxSpec } from '../components/BattleFx';
import { useGame, teamMonsters, monsterStats } from '../game/store';
import type { WeeklyScoreOutcome } from '../game/store';
import { useUi } from '../game/uiStore';
import { track } from '../game/telemetry';
import { getBattleDef } from '../game/battle/defs';
import type { BattleDef } from '../game/battle/defs';
import { weeklyDamageScore } from '../game/battle/simulate';
import { WEEKLY_SCORE_TIERS } from '../data/tower';
import { RUNE_SETS } from '../data/runes';
import { STATUS_META, ELEMENTS, formatNum, POTION_META } from '../game/constants';
import { BattleEngine } from '../game/battle/engine';
import { buildAllyUnits, buildEnemyWaves } from '../game/battle/units';
import { AUTO_STRATEGIES, AUTO_STRATEGY_META, unitThreat } from '../game/battle/ai';
import { getAdvantage } from '../game/battle/calc';
import type { BattleEvent, BattleStatLine, BattleUnitInput } from '../game/battle/types';
import type { AutoStrategy, BattleMode, Element, RewardSummary, SkillDef, SkillIcon, StatusId } from '../game/types';
import { playSfx, type SfxName } from '../audio/sfx';
import bgMeadow from '../assets/bg/meadow.webp';
import bgVolcano from '../assets/bg/volcano.webp';
import bgTemple from '../assets/bg/temple.webp';
import bgCave from '../assets/bg/cave.webp';

// 帧动画：攻击/受击播完后回到待机（略长于 CSS 前冲/抖动时长，保证最后一个关键帧可见）
const FX_ANIM_HOLD_MS: Record<'hit' | 'act', number> = { hit: 380, act: 440 };

// ==================== 视图模型 ====================

interface UnitView {
  id: string;
  side: 'ally' | 'enemy';
  speciesId: string;
  name: string;
  element: Element;
  star: number;
  level: number;
  isBoss?: boolean;
  maxHp: number;
  hp: number;
  shield: number;
  alive: boolean;
  statuses: { id: StatusId; turns: number }[];
  atb: number;
}

interface FloatText {
  key: number;
  unitId: string;
  text: string;
  kind: string;
  offset: number;
  delay: number;
  /** 可选：伤害类浮字带属性色 */
  element?: Element;
}

interface BannerState {
  key: number;
  title: string;
  sub?: string;
  kind: 'wave' | 'skill' | 'extra';
  icon?: SkillIcon;
  element?: Element;
}

interface InputState {
  actorId: string;
  skills: SkillDef[];
  cooldowns: number[];
}

interface TargetMode {
  skillIndex: number;
  side: 'enemy' | 'ally';
}

interface ResultState {
  victory: boolean;
  turns: number;
  survivors: number;
  totalAllies: number;
  summary: RewardSummary | null;
  mvp?: { unitId: string; speciesId: string; name: string; damage: number };
  stats: BattleStatLine[];
  stars: number;
  /** 周常计分关：按伤害得分结算，不显示胜负与星级 */
  scoreMode?: boolean;
  timedOut?: boolean;
  score?: number;
  bestScore?: number;
  newTiers?: number[];
  weeklyReward?: WeeklyScoreOutcome['reward'];
  /** P1-18：本场我方生效的套装效果（2/4 件套），结算时列出 */
  setEffects?: { name: string; effect: string }[];
}

function allyViewFromInput(input: BattleUnitInput): UnitView {
  return {
    id: input.id,
    side: 'ally',
    speciesId: input.speciesId,
    name: input.name,
    element: input.element,
    star: input.star,
    level: input.level,
    maxHp: input.maxHp,
    hp: input.maxHp,
    shield: 0,
    alive: true,
    statuses: [],
    atb: 0,
  };
}

function updateUnit(
  views: Record<string, UnitView>,
  id: string,
  fn: (u: UnitView) => UnitView
): Record<string, UnitView> {
  const u = views[id];
  if (!u) return views;
  return { ...views, [id]: fn(u) };
}

function withStatus(list: { id: StatusId; turns: number }[], id: StatusId, turns: number) {
  return [...list.filter((s) => s.id !== id), { id, turns }];
}

type BattleTheme = 'meadow' | 'volcano' | 'temple' | 'cave';

const BATTLE_BG: Record<BattleTheme, string> = {
  meadow: bgMeadow,
  volcano: bgVolcano,
  temple: bgTemple,
  cave: bgCave,
};

interface AmbParticle {
  left: number;
  top: number;
  size: number;
  dur: number;
  delay: number;
  drift: number;
  kind: number;
}

/** 确定性生成环境粒子（花粉 / 火星 / 星屑 / 荧光），按主题区分 */
function makeAmbient(theme: BattleTheme): AmbParticle[] {
  let s = 977 + theme.length * 7919;
  const rnd = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  const count = theme === 'temple' ? 22 : theme === 'volcano' ? 20 : 16;
  const out: AmbParticle[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      left: Math.round(rnd() * 980) / 10 + 1,
      top: Math.round((8 + rnd() * 66) * 10) / 10,
      size: 2 + Math.floor(rnd() * 4),
      dur: 4200 + Math.floor(rnd() * 5200),
      delay: -Math.floor(rnd() * 7000),
      drift: Math.round((rnd() * 2 - 1) * 34),
      kind: i % 3,
    });
  }
  return out;
}

function stageTheme(mode: BattleMode, id: string): BattleTheme {
  return getBattleDef(mode, id)?.theme ?? 'meadow';
}

function stageCost(mode: BattleMode, id: string): number {
  return getBattleDef(mode, id)?.cost ?? 0;
}

function stageTitle(mode: BattleMode, id: string): string {
  const def = getBattleDef(mode, id);
  if (def) return def.name;
  return mode === 'story' ? id : `第${id}层`;
}

/** 周常奖励文本（金币 / 粉尘 / 灵露） */
function weeklyRewardText(r: WeeklyScoreOutcome['reward']): string {
  if (!r) return '';
  const parts: string[] = [];
  if (r.gold) parts.push(`金币 +${formatNum(r.gold)}`);
  if (r.runeDust) parts.push(`符文粉尘 +${r.runeDust}`);
  if (r.potionSmall) parts.push(`${POTION_META.small.name}×${r.potionSmall}`);
  if (r.potionMedium) parts.push(`${POTION_META.medium.name}×${r.potionMedium}`);
  if (r.potionLarge) parts.push(`${POTION_META.large.name}×${r.potionLarge}`);
  return parts.join(' · ');
}

export function BattleScreen() {
  const battleKey = useUi((s) => s.battleKey);
  const leaveBattle = useUi((s) => s.leaveBattle);
  const retryBattle = useUi((s) => s.retryBattle);
  const openConfirm = useUi((s) => s.openConfirm);
  const toast = useUi((s) => s.toast);

  const settings = useGame((s) => s.settings);

  const [views, setViews] = useState<Record<string, UnitView>>({});
  const [floats, setFloats] = useState<FloatText[]>([]);
  const [banner, setBanner] = useState<BannerState | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  const [fxKeys, setFxKeys] = useState<Record<string, number>>({});
  const [fxType, setFxType] = useState<Record<string, 'hit' | 'act'>>({});
  const [phase, setPhase] = useState<'running' | 'input' | 'ended'>('running');
  const [inputState, setInputState] = useState<InputState | null>(null);
  const [targetMode, setTargetMode] = useState<TargetMode | null>(null);
  const [descIndex, setDescIndex] = useState(0);
  /** 体验优化：桌面悬停 / 键盘聚焦时预览技能说明（不改变选中态、不触发确认），移开即恢复 */
  const [hoverSkill, setHoverSkill] = useState<number | null>(null);
  /** 已点选但尚未确认释放的技能下标；再次点击同一技能才确认（防止误触直接释放） */
  const [pendingSkill, setPendingSkill] = useState<number | null>(null);
  const [auto, setAuto] = useState(settings.autoBattle);
  const [autoStrategy, setAutoStrategy] = useState<AutoStrategy>(settings.autoStrategy ?? 'default');
  const [speed, setSpeed] = useState(settings.speed);
  const [waveInfo, setWaveInfo] = useState<{ wave: number; total: number; boss: boolean }>({ wave: 1, total: 1, boss: false });
  const [result, setResult] = useState<ResultState | null>(null);
  const [meta, setMeta] = useState<{ mode: BattleMode; id: string } | null>(null);
  const [orderTick, setOrderTick] = useState(0);
  const [turnNo, setTurnNo] = useState(0);
  const [fx, setFx] = useState<FxItem[]>([]);
  const [shakeKey, setShakeKey] = useState(0);
  const [strategyMenuOpen, setStrategyMenuOpen] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [autoTip, setAutoTip] = useState(false);

  const theme = meta ? stageTheme(meta.mode, meta.id) : 'meadow';
  const ambient = useMemo(() => makeAmbient(theme), [theme]);

  const engineRef = useRef<BattleEngine | null>(null);
  const runTokenRef = useRef(0);
  const autoRef = useRef(auto);
  const strategyRef = useRef<AutoStrategy>(autoStrategy);
  const speedRef = useRef(speed);
  /** 策略菜单打开时暂停战斗推进 */
  const pauseRef = useRef(false);
  const teamIdsRef = useRef<string[]>([]);
  const rewardGrantedRef = useRef(false);
  const floatSeqRef = useRef(0);
  const bannerSeqRef = useRef(0);
  const sfxGateRef = useRef<Record<string, number>>({});
  const retryBusyRef = useRef(false);
  const fieldRef = useRef<HTMLDivElement>(null);
  const fxSeqRef = useRef(0);
  const fxTimersRef = useRef<number[]>([]);
  const fxResetTimersRef = useRef<Record<string, number>>({});
  const lastSkillRef = useRef<{ icon: SkillIcon; element: Element; role: FxRole } | null>(null);
  const tutorialShownRef = useRef(false);
  const topWrapRef = useRef<HTMLDivElement>(null);

  autoRef.current = auto;
  strategyRef.current = autoStrategy;
  speedRef.current = speed;

  // 音效节流（多段攻击 / 群体治疗时避免叠音）
  const sfx = useCallback((name: SfxName, minGap = 70) => {
    const now = performance.now();
    const last = sfxGateRef.current[name] ?? 0;
    if (now - last < minGap) return;
    sfxGateRef.current[name] = now;
    playSfx(name);
  }, []);

  const addFloat = useCallback((unitId: string, text: string, kind: string, delay = 0, element?: Element) => {
    const key = ++floatSeqRef.current;
    const offset = Math.round((Math.random() * 26 - 13) * 10) / 10;
    setFloats((prev) => [...prev.slice(-16), { key, unitId, text, kind, offset, delay, element }]);
    window.setTimeout(() => {
      setFloats((prev) => prev.filter((f) => f.key !== key));
    }, 1150 + delay);
  }, []);

  const markFx = useCallback((unitId: string, type: 'hit' | 'act') => {
    setFxKeys((prev) => ({ ...prev, [unitId]: (prev[unitId] ?? 0) + 1 }));
    setFxType((prev) => ({ ...prev, [unitId]: type }));
    const timers = fxResetTimersRef.current;
    if (timers[unitId]) window.clearTimeout(timers[unitId]);
    timers[unitId] = window.setTimeout(() => {
      delete timers[unitId];
      setFxType((prev) => {
        if (prev[unitId] !== type) return prev;
        const next = { ...prev };
        delete next[unitId];
        return next;
      });
    }, FX_ANIM_HOLD_MS[type]);
  }, []);

  // ==================== 技能特效 ====================

  const triggerShake = useCallback(() => {
    setShakeKey((k) => k + 1);
  }, []);

  useEffect(() => {
    if (shakeKey === 0) return;
    const el = fieldRef.current;
    if (!el) return;
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
    const t = window.setTimeout(() => el.classList.remove('shake'), 380);
    return () => window.clearTimeout(t);
  }, [shakeKey]);

  useEffect(
    () => () => {
      for (const t of fxTimersRef.current) window.clearTimeout(t);
      fxTimersRef.current = [];
      for (const t of Object.values(fxResetTimersRef.current)) window.clearTimeout(t);
      fxResetTimersRef.current = {};
    },
    []
  );

  /** 取单位精灵中心在战场容器内的坐标 */
  const unitPoint = useCallback((unitId: string): { x: number; y: number } | null => {
    const field = fieldRef.current;
    if (!field) return null;
    const el = field.querySelector(`[data-testid="unit-${unitId}"] .unit-sprite img`);
    if (!el) return null;
    const fr = field.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2 - fr.left, y: r.top + r.height / 2 - fr.top };
  }, []);

  const pushFx = useCallback((specs: FxSpec[]) => {
    if (specs.length === 0) return;
    const items = specs.map((sp) => makeFx(++fxSeqRef.current, sp));
    setFx((prev) => [...prev.slice(-70), ...items]);
    for (const it of items) {
      const life = it.delay + it.dur * 1.7 + 180;
      const t = window.setTimeout(() => {
        setFx((prev) => prev.filter((f) => f.id !== it.id));
      }, life);
      fxTimersRef.current.push(t);
      if (fxTimersRef.current.length > 200) fxTimersRef.current.splice(0, 100);
    }
  }, []);

  const clearFx = useCallback(() => {
    for (const t of fxTimersRef.current) window.clearTimeout(t);
    fxTimersRef.current = [];
    setFx([]);
  }, []);

  const sleep = useCallback((ms: number, token: number) => {
    // 分片等待：策略菜单打开时暂停倒计时，关闭后继续
    return new Promise<boolean>((resolve) => {
      let remaining = Math.max(0, ms);
      const step = () => {
        if (runTokenRef.current !== token) {
          resolve(false);
          return;
        }
        if (pauseRef.current) {
          window.setTimeout(step, 60);
          return;
        }
        if (remaining <= 0) {
          resolve(true);
          return;
        }
        const chunk = Math.min(remaining, 60);
        remaining -= chunk;
        window.setTimeout(step, chunk);
      };
      step();
    });
  }, []);

  useEffect(() => {
    pauseRef.current = strategyMenuOpen;
  }, [strategyMenuOpen]);

  // ==================== 事件播放 ====================

  const playEvents = useCallback(
    async (events: BattleEvent[], token: number) => {
      const engine = engineRef.current;
      if (!engine) return;
      const delay = (base: number) => base / speedRef.current;

      for (const ev of events) {
        if (runTokenRef.current !== token) return;
        switch (ev.type) {
          case 'waveStart': {
            setViews((prev) => {
              const next: Record<string, UnitView> = {};
              for (const [k, u] of Object.entries(prev)) {
                if (u.side === 'ally') next[k] = { ...u, statuses: [], shield: 0, atb: 0 };
              }
              for (const e of ev.enemies) {
                const bu = engine.getUnit(e.id);
                next[e.id] = {
                  id: e.id,
                  side: 'enemy',
                  speciesId: e.speciesId,
                  name: e.name,
                  element: e.element,
                  star: e.star,
                  level: e.level,
                  isBoss: e.isBoss,
                  maxHp: bu?.maxHp ?? 1,
                  hp: bu?.maxHp ?? 1,
                  shield: 0,
                  alive: true,
                  statuses: [],
                  atb: 0,
                };
              }
              return next;
            });
            setWaveInfo({ wave: ev.wave + 1, total: ev.totalWaves, boss: ev.boss });
            setBanner({
              key: ++bannerSeqRef.current,
              title: `第 ${ev.wave + 1} / ${ev.totalWaves} 波`,
              sub: ev.boss ? '首领出现了！' : '敌人出现了',
              kind: 'wave',
            });
            if (ev.wave === 0) sfx('gacha', 200);
            await sleep(delay(720), token);
            break;
          }
          case 'waveClear': {
            setBanner({ key: ++bannerSeqRef.current, title: '波次清除！', sub: '乘胜追击', kind: 'wave' });
            sfx('confirm', 200);
            await sleep(delay(520), token);
            break;
          }
          case 'battleEnd': {
            // 由 runLoop 统一处理
            break;
          }
          case 'turnStart': {
            setActingId(ev.unitId);
            await sleep(delay(130), token);
            break;
          }
          case 'skipTurn': {
            const label = ev.reason === 'STUN' ? '眩晕' : '冰冻';
            addFloat(ev.unitId, `${label}·无法行动`, 'debuff');
            const sp0 = unitPoint(ev.unitId);
            if (sp0) {
              pushFx([
                {
                  shape: 'debuff',
                  element: ev.reason === 'FREEZE' ? 'water' : 'light',
                  x: sp0.x,
                  y: sp0.y,
                  delay: 0,
                  dur: Math.max(180, 420 / speedRef.current),
                },
              ]);
            }
            sfx('debuff');
            await sleep(delay(540), token);
            break;
          }
          case 'dot': {
            const meta2 = STATUS_META[ev.status];
            addFloat(ev.unitId, `${meta2.name} -${ev.amount}`, 'dot', 0, ev.status === 'BURN' ? 'fire' : 'dark');
            const dp = unitPoint(ev.unitId);
            if (dp) {
              pushFx([
                {
                  shape: 'impact',
                  element: ev.status === 'BURN' ? 'fire' : 'dark',
                  x: dp.x,
                  y: dp.y,
                  delay: 0,
                  dur: Math.max(140, 340 / speedRef.current),
                  seed: ev.amount + 11,
                },
              ]);
            }
            setViews((prev) => updateUnit(prev, ev.unitId, (u) => ({ ...u, hp: ev.hpAfter, alive: !ev.killed })));
            markFx(ev.unitId, 'hit');
            sfx('hit');
            await sleep(delay(360), token);
            break;
          }
          case 'skill': {
            const actor = engine.getUnit(ev.actorId);
            const role = iconRole(ev.icon);
            const sp = speedRef.current;
            lastSkillRef.current = { icon: ev.icon, element: ev.element, role };
            setBanner({
              key: ++bannerSeqRef.current,
              title: ev.skillName,
              sub: `${actor?.name ?? ''}${ev.counter ? ' · 反击' : ''}`,
              kind: 'skill',
              icon: ev.icon,
              element: ev.element,
            });
            setActingId(ev.actorId);
            markFx(ev.actorId, 'act');
            sfx(ev.side === 'enemy' ? 'hit' : 'confirm', 90);

            const from = unitPoint(ev.actorId);
            if (from) {
              const specs: FxSpec[] = [
                {
                  shape: 'cast',
                  element: ev.element,
                  x: from.x,
                  y: from.y,
                  delay: 0,
                  dur: Math.max(160, 440 / sp),
                  big: ev.aoe,
                },
              ];
              const targets = ev.targetIds
                .map((id) => ({ id, p: unitPoint(id) }))
                .filter((t): t is { id: string; p: { x: number; y: number } } => !!t.p)
                .slice(0, 6);
              const ranged = role === 'ranged';
              if (ev.aoe && targets.length > 0) {
                specs.push({
                  shape: 'flash',
                  element: ev.element,
                  x: 0,
                  y: 0,
                  delay: Math.round(120 / sp),
                  dur: Math.max(180, 500 / sp),
                });
              }
              if (ranged) {
                targets.forEach((t, i) => {
                  const dx = t.p.x - from.x;
                  const dy = t.p.y - from.y;
                  const dist = Math.hypot(dx, dy);
                  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
                  specs.push({
                    shape: 'orb',
                    element: ev.element,
                    x: from.x,
                    y: from.y,
                    dx,
                    dy,
                    dist,
                    angle,
                    delay: Math.round((70 + i * 30) / sp),
                    dur: Math.max(120, 250 / sp),
                  });
                });
              }
              pushFx(specs);
            }

            await sleep(delay(290), token);
            break;
          }
          case 'damage': {
            const kind = ev.crit ? 'crit' : ev.advantage === 'up' ? 'adv' : ev.advantage === 'down' ? 'weak' : 'dmg';
            const prefix = ev.crit ? '暴击 ' : ev.advantage === 'up' ? '克制 ' : ev.advantage === 'down' ? '被克 ' : '';
            addFloat(ev.targetId, `${prefix}-${ev.amount}`, kind, 0, ev.element);
            if (ev.absorbed > 0) addFloat(ev.targetId, `护盾 -${ev.absorbed}`, 'shield', 110);
            setViews((prev) =>
              updateUnit(prev, ev.targetId, (u) => ({
                ...u,
                hp: ev.hpAfter,
                shield: ev.shieldAfter,
                alive: !ev.killed,
              }))
            );
            markFx(ev.targetId, 'hit');
            sfx(ev.crit ? 'crit' : 'hit', 60);

            const hitAt = unitPoint(ev.targetId);
            if (hitAt) {
              const sp = speedRef.current;
              const last = lastSkillRef.current;
              const hitShape = last?.role === 'blast' ? 'boom' : last?.role === 'melee' ? 'melee' : 'impact';
              const specs: FxSpec[] = [
                {
                  shape: hitShape,
                  element: ev.element,
                  x: hitAt.x,
                  y: hitAt.y,
                  delay: 0,
                  dur: Math.max(150, (ev.crit ? 480 : 380) / sp),
                  big: ev.crit,
                  seed: ev.amount + ev.targetId.length * 13,
                },
              ];
              if (ev.crit) {
                specs.push({
                  shape: 'flash',
                  element: ev.element,
                  x: 0,
                  y: 0,
                  delay: 0,
                  dur: Math.max(120, 280 / sp),
                  big: true,
                });
                triggerShake();
              }
              pushFx(specs);
            }

            await sleep(delay(ev.crit ? 240 : 160), token);
            break;
          }
          case 'heal': {
            addFloat(ev.targetId, `+${ev.amount}`, 'heal');
            setViews((prev) => updateUnit(prev, ev.targetId, (u) => ({ ...u, hp: ev.hpAfter })));
            const hp = unitPoint(ev.targetId);
            if (hp) {
              pushFx([
                {
                  shape: 'heal',
                  element: 'wind',
                  x: hp.x,
                  y: hp.y,
                  delay: 0,
                  dur: Math.max(200, 520 / speedRef.current),
                  seed: ev.amount + 7,
                },
              ]);
            }
            sfx('heal', 90);
            await sleep(delay(200), token);
            break;
          }
          case 'shield': {
            addFloat(ev.targetId, `护盾 +${ev.amount}`, 'shield');
            setViews((prev) =>
              updateUnit(prev, ev.targetId, (u) => ({
                ...u,
                shield: u.shield + ev.amount,
                statuses: withStatus(u.statuses, 'SHIELD', ev.turns),
              }))
            );
            const shp = unitPoint(ev.targetId);
            if (shp) {
              pushFx([
                {
                  shape: 'shield',
                  element: 'water',
                  x: shp.x,
                  y: shp.y,
                  delay: 0,
                  dur: Math.max(200, 520 / speedRef.current),
                },
              ]);
            }
            sfx('shield', 90);
            await sleep(delay(190), token);
            break;
          }
          case 'status': {
            const st = STATUS_META[ev.status];
            if (ev.applied) {
              addFloat(ev.targetId, st.name, st.kind === 'buff' ? 'buff' : 'debuff');
              setViews((prev) =>
                updateUnit(prev, ev.targetId, (u) => ({
                  ...u,
                  statuses: withStatus(u.statuses, ev.status, ev.turns),
                }))
              );
              const stp = unitPoint(ev.targetId);
              if (stp) {
                const isBuff = st.kind === 'buff';
                pushFx([
                  {
                    shape: isBuff ? 'buff' : 'debuff',
                    element: 'wind',
                    x: stp.x,
                    y: stp.y,
                    delay: 0,
                    dur: Math.max(200, 460 / speedRef.current),
                    seed: ev.status.length * 17,
                  },
                ]);
              }
              sfx(st.kind === 'buff' ? 'buff' : 'debuff', 90);
            } else {
              addFloat(ev.targetId, '抵抗', 'miss');
            }
            await sleep(delay(120), token);
            break;
          }
          case 'statusExpire': {
            setViews((prev) =>
              updateUnit(prev, ev.targetId, (u) => ({
                ...u,
                statuses: u.statuses.filter((s) => s.id !== ev.status),
                shield: ev.status === 'SHIELD' ? 0 : u.shield,
              }))
            );
            await sleep(delay(50), token);
            break;
          }
          case 'cleanse': {
            if (ev.removed.length > 0) {
              addFloat(ev.targetId, '净化', 'buff');
              const cp = unitPoint(ev.targetId);
              if (cp) {
                pushFx([
                  {
                    shape: 'heal',
                    element: 'wind',
                    x: cp.x,
                    y: cp.y,
                    delay: 0,
                    dur: Math.max(200, 480 / speedRef.current),
                    seed: ev.removed.length * 19,
                  },
                ]);
              }
            }
            setViews((prev) =>
              updateUnit(prev, ev.targetId, (u) => ({
                ...u,
                statuses: u.statuses.filter((s) => !ev.removed.includes(s.id)),
              }))
            );
            sfx('buff', 90);
            await sleep(delay(150), token);
            break;
          }
          case 'strip': {
            if (ev.removed.length > 0) {
              addFloat(ev.targetId, '驱散', 'debuff');
              const sp2 = unitPoint(ev.targetId);
              if (sp2) {
                pushFx([
                  {
                    shape: 'debuff',
                    element: 'dark',
                    x: sp2.x,
                    y: sp2.y,
                    delay: 0,
                    dur: Math.max(200, 440 / speedRef.current),
                    seed: ev.removed.length * 23,
                  },
                ]);
              }
            }
            setViews((prev) =>
              updateUnit(prev, ev.targetId, (u) => ({
                ...u,
                statuses: u.statuses.filter((s) => !ev.removed.includes(s.id)),
              }))
            );
            await sleep(delay(150), token);
            break;
          }
          case 'atb': {
            if (ev.applied) {
              const pct = Math.round(Math.abs(ev.delta) * 100);
              addFloat(ev.targetId, ev.delta > 0 ? `拉条 +${pct}%` : `击退 -${pct}%`, 'atb');
            }
            setViews((prev) => updateUnit(prev, ev.targetId, (u) => ({ ...u, atb: ev.atbAfter })));
            await sleep(delay(110), token);
            break;
          }
          case 'death': {
            const deadAt = unitPoint(ev.unitId);
            if (deadAt) {
              pushFx([
                {
                  shape: 'death',
                  element: 'dark',
                  x: deadAt.x,
                  y: deadAt.y,
                  delay: 0,
                  dur: Math.max(200, 480 / speedRef.current),
                },
              ]);
            }
            setViews((prev) => updateUnit(prev, ev.unitId, (u) => ({ ...u, alive: false, hp: 0 })));
            sfx('cancel', 120);
            await sleep(delay(160), token);
            break;
          }
          case 'extraTurn': {
            const u = engine.getUnit(ev.unitId);
            setBanner({
              key: ++bannerSeqRef.current,
              title: '暴走！额外回合',
              sub: `${u?.name ?? ''} 再次行动`,
              kind: 'extra',
              icon: 'bolt',
              element: 'light',
            });
            const ep = unitPoint(ev.unitId);
            if (ep) {
              pushFx([
                {
                  shape: 'extra',
                  element: 'light',
                  x: ep.x,
                  y: ep.y,
                  delay: 0,
                  dur: Math.max(200, 520 / speedRef.current),
                  big: true,
                },
              ]);
            }
            sfx('buff', 120);
            await sleep(delay(520), token);
            break;
          }
        }
        setTurnNo(engineRef.current?.turnCount ?? 0);
        setOrderTick((t) => t + 1);
      }
    },
    [addFloat, markFx, pushFx, sfx, sleep, triggerShake, unitPoint]
  );

  // ==================== 战斗流程 ====================

  const metaRef = useRef<{ mode: BattleMode; id: string } | null>(null);
  const defRef = useRef<BattleDef | null>(null);

  const finishBattle = useCallback(
    (victory: boolean, turns: number, token: number, timedOut = false) => {
      if (runTokenRef.current !== token) return;
      const engine = engineRef.current;
      const m = metaRef.current;
      if (!engine || !m) return;
      const survivors = engine.aliveUnits('ally').length;
      const mvp = engine.getMvp();
      const scoreMode = m.mode === 'weekly' || !!defRef.current?.scoreMode;
      let summary: RewardSummary | null = null;
      let weeklyOut: WeeklyScoreOutcome | null = null;
      if (scoreMode) {
        // 周常计分关：无论胜负 / 是否打满限时，都按对 BOSS 造成的总伤害结算
        if (!rewardGrantedRef.current) {
          rewardGrantedRef.current = true;
          weeklyOut = useGame.getState().resolveWeeklyScore(weeklyDamageScore(engine));
        }
      } else if (victory && !rewardGrantedRef.current) {
        rewardGrantedRef.current = true;
        summary = useGame.getState().resolveBattleRewards({
          mode: m.mode,
          id: m.id,
          survivors,
          teamIds: teamIdsRef.current,
        });
      }
      // P1-18：汇总我方本场生效的套装效果，结算面板列出套装贡献
      const setEffects: { name: string; effect: string }[] = [];
      const gs = useGame.getState();
      const seenSet = new Set<string>();
      for (const tid of teamIdsRef.current) {
        const tm = gs.monsters.find((x) => x.id === tid);
        if (!tm) continue;
        const st = monsterStats({ runes: gs.runes }, tm);
        for (const [setId, count] of Object.entries(st.setCounts)) {
          const def = RUNE_SETS[setId as keyof typeof RUNE_SETS];
          if (!def) continue;
          if (count >= 4) {
            const key = `${setId}-4`;
            if (!seenSet.has(key)) {
              seenSet.add(key);
              if (def.four) setEffects.push({ name: `${def.name} 4件套`, effect: def.four.desc });
            }
          }
          if (count >= 2) {
            const key = `${setId}-2`;
            if (!seenSet.has(key)) {
              seenSet.add(key);
              if (def.two) setEffects.push({ name: `${def.name} 2件套`, effect: def.two.desc });
            }
          }
        }
      }
      setPhase('ended');
      setInputState(null);
      setTargetMode(null);
      setActingId(null);
      setBanner(null);
      playSfx(scoreMode ? 'victory' : victory ? 'victory' : 'defeat');
      setResult({
        victory,
        turns,
        survivors,
        totalAllies: Math.max(1, teamIdsRef.current.length),
        summary,
        mvp,
        stats: engine.getAllyStats(),
        stars: summary?.stars ?? 0,
        scoreMode,
        timedOut,
        score: weeklyOut?.score,
        bestScore: weeklyOut?.bestScore,
        newTiers: weeklyOut?.newTiers,
        weeklyReward: weeklyOut?.reward,
        setEffects,
      });
    },
    []
  );

  const runLoop = useCallback(
    async (token: number) => {
      const engine = engineRef.current;
      if (!engine) return;
      let guard = 0;
      while (runTokenRef.current === token && guard < 3000) {
        guard++;
        if (pauseRef.current) {
          await sleep(60, token);
          if (runTokenRef.current !== token) return;
          continue;
        }
        const maxActions = defRef.current?.maxActions ?? 0;
        if (maxActions > 0 && !engine.finished && engine.turnCount >= maxActions) {
          // 限时行动次数用尽（周常计分关）：直接进入计分结算
          finishBattle(false, engine.turnCount, token, true);
          return;
        }
        const { actorId, events } = engine.nextTurn();
        setTurnNo(engine.turnCount);
        await playEvents(events, token);
        if (runTokenRef.current !== token) return;
        const endEv = events.find((e) => e.type === 'battleEnd') as
          | Extract<BattleEvent, { type: 'battleEnd' }>
          | undefined;
        if (endEv) {
          finishBattle(endEv.victory, endEv.turns, token);
          return;
        }
        if (!actorId) {
          if (events.length === 0) break; // 防御：无事件且无行动者时避免空转
          continue;
        }
        const actor = engine.getUnit(actorId);
        if (!actor) continue;
        if (autoRef.current || actor.side === 'enemy') {
          await sleep(actor.side === 'enemy' ? 240 : 160, token);
          if (runTokenRef.current !== token) return;
          // 策略只作用于我方自动托管；敌方始终使用默认策略
          const action = engine.autoAction(actorId, actor.side === 'ally' ? strategyRef.current : 'default');
          const evs = engine.execute(actorId, action.skillIndex, action.targetIds);
          await playEvents(evs, token);
          if (runTokenRef.current !== token) return;
          continue;
        }
        // 轮到玩家手动操作
        setActingId(actorId);
        setDescIndex(0);
        setPendingSkill(null);
        setTargetMode(null);
        setInputState({
          actorId,
          skills: actor.skills.map((s) => ({ ...s, effects: [...s.effects] })),
          cooldowns: [...actor.cooldowns],
        });
        setPhase('input');
        setOrderTick((t) => t + 1);
        return;
      }
    },
    [finishBattle, playEvents, sleep]
  );

  // 初始化 / 重开
  useEffect(() => {
    const ui = useUi.getState();
    const cfg = ui.battleConfig;
    if (!cfg) return;
    const game = useGame.getState();
    const team = teamMonsters(game);
    if (team.length === 0) {
      ui.leaveBattle();
      ui.toast('队伍为空，请先编队上阵', 'error');
      return;
    }
    const allies = buildAllyUnits(team, game.runes);
    const def = getBattleDef(cfg.mode, cfg.id);
    if (!def) {
      ui.leaveBattle();
      ui.toast('关卡不存在或已下线', 'error');
      return;
    }
    const waves = buildEnemyWaves(def.waves);
    const seed = (Date.now() ^ (ui.battleKey * 7919)) >>> 0;
    ui.setLastBattleSeed(seed);
    const engine = new BattleEngine({ allies, waves, seed });
    engineRef.current = engine;
    metaRef.current = { mode: cfg.mode, id: cfg.id };
    defRef.current = def;
    teamIdsRef.current = team.map((m) => m.id);
    rewardGrantedRef.current = false;

    const initial: Record<string, UnitView> = {};
    for (const a of allies) initial[a.id] = allyViewFromInput(a);

    setMeta({ mode: cfg.mode, id: cfg.id });
    setViews(initial);
    setFloats([]);
    setBanner(null);
    setActingId(null);
    for (const t of Object.values(fxResetTimersRef.current)) window.clearTimeout(t);
    fxResetTimersRef.current = {};
    setFxKeys({});
    setFxType({});
    clearFx();
    lastSkillRef.current = null;
    setResult(null);
    setInputState(null);
    setTargetMode(null);
    setPendingSkill(null);
    setPhase('running');
    setTurnNo(0);
    setWaveInfo({ wave: 1, total: waves.length, boss: false });
    retryBusyRef.current = false;
    setStrategyMenuOpen(false);
    tutorialShownRef.current = false;
    setShowTutorial(false);

    // 第 2 场起：提示可开启自动托管（仅提示一次，写入本机 localStorage）
    let autoTipSeen = false;
    try {
      autoTipSeen = localStorage.getItem('starbond-auto-tip-shown') === '1';
    } catch {
      autoTipSeen = false;
    }
    const shouldShowAutoTip = useGame.getState().stats.battlesWon >= 1 && !autoRef.current && !autoTipSeen;
    if (shouldShowAutoTip) {
      try {
        localStorage.setItem('starbond-auto-tip-shown', '1');
      } catch {
        // 忽略存储不可用
      }
    }
    setAutoTip(shouldShowAutoTip);

    const token = ++runTokenRef.current;
    void runLoop(token);

    return () => {
      runTokenRef.current++;
    };
  }, [battleKey, runLoop, clearFx]);

  // 首场手动战斗：首次进入可操作状态时显示教学提示
  useEffect(() => {
    if (phase !== 'input' || auto || tutorialShownRef.current) return;
    if (useGame.getState().stats.battlesWon !== 0) return;
    tutorialShownRef.current = true;
    setShowTutorial(true);
  }, [phase, auto]);

  // 策略面板：点击面板外 / 按 Esc 关闭
  useEffect(() => {
    if (!strategyMenuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (topWrapRef.current && !topWrapRef.current.contains(e.target as Node)) {
        setStrategyMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setStrategyMenuOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [strategyMenuOpen]);

  // ==================== 玩家操作 ====================

  const submitAction = useCallback(
    async (skillIndex: number, targetIds: string[]) => {
      const engine = engineRef.current;
      const inp = inputState;
      if (!engine || !inp || phase !== 'input') return;
      const token = runTokenRef.current;
      setPhase('running');
      setInputState(null);
      setTargetMode(null);
      setPendingSkill(null);
      const evs = engine.execute(inp.actorId, skillIndex, targetIds);
      await playEvents(evs, token);
      if (runTokenRef.current !== token) return;
      await runLoop(token);
    },
    [inputState, phase, playEvents, runLoop]
  );

  const onSkillClick = (index: number) => {
    if (phase !== 'input' || !inputState) return;
    const skill = inputState.skills[index];
    if (!skill) return;
    setDescIndex(index);
    if ((inputState.cooldowns[index] ?? 0) > 0) {
      sfx('error');
      return;
    }
    if (targetMode && targetMode.skillIndex === index) {
      setTargetMode(null);
      setPendingSkill(index);
      sfx('cancel');
      return;
    }
    // 第一次点选：只选中并查看技能说明（不释放、不进入选目标）
    if (pendingSkill !== index) {
      setPendingSkill(index);
      setTargetMode(null);
      sfx('click');
      return;
    }
    // 第二次点选同一技能：确认释放
    const needTarget = !skill.aoe && skill.side !== 'self';
    if (!needTarget) {
      void submitAction(index, []);
      return;
    }
    sfx('click');
    setTargetMode({ skillIndex: index, side: skill.side === 'enemy' ? 'enemy' : 'ally' });
  };

  const onUnitClick = (unitId: string) => {
    if (!targetMode || phase !== 'input' || !inputState) return;
    const u = views[unitId];
    if (!u || !u.alive || u.side !== targetMode.side) {
      sfx('error');
      return;
    }
    void submitAction(targetMode.skillIndex, [unitId]);
  };

  const toggleAuto = () => {
    const next = !auto;
    autoRef.current = next;
    setAuto(next);
    useGame.getState().updateSettings({ autoBattle: next });
    setAutoTip(false);
    setStrategyMenuOpen(false);
    track('battle_control_toggle', { mode: next ? 'auto' : 'manual' });
    playSfx('click');
    if (next && phase === 'input') {
      setPhase('running');
      setInputState(null);
      setTargetMode(null);
      setPendingSkill(null);
      void runLoop(runTokenRef.current);
    }
  };

  const cycleSpeed = () => {
    const next = speed === 1 ? 2 : speed === 3 ? 1 : 3;
    speedRef.current = next;
    setSpeed(next);
    useGame.getState().updateSettings({ speed: next });
    playSfx('click');
  };

  const selectStrategy = (st: AutoStrategy) => {
    strategyRef.current = st;
    setAutoStrategy(st);
    useGame.getState().updateSettings({ autoStrategy: st });
    playSfx('confirm');
    toast(`自动策略：${AUTO_STRATEGY_META[st].label}`, 'info');
    setStrategyMenuOpen(false);
  };

  const retreat = () => {
    openConfirm({
      title: '撤退确认',
      message: '确定放弃本次战斗吗？已消耗的体力不会返还。',
      confirmLabel: '撤退',
      danger: true,
      onConfirm: () => {
        playSfx('cancel');
        leaveBattle();
      },
    });
  };

  /** 跳过演出：按当前自动策略把当前战斗快速模拟到结束并直接结算（不消耗额外体力） */
  const skipBattle = () => {
    const engine = engineRef.current;
    if (!engine || !metaRef.current || phase === 'ended') return;
    const token = ++runTokenRef.current;
    pauseRef.current = false;
    setStrategyMenuOpen(false);
    setTargetMode(null);
    setInputState(null);
    setPendingSkill(null);
    let guard = 0;
    while (!engine.finished && guard < 5000) {
      guard++;
      const maxActions = defRef.current?.maxActions ?? 0;
      if (maxActions > 0 && engine.turnCount >= maxActions) {
        finishBattle(false, engine.turnCount, token, true);
        return;
      }
      const { actorId } = engine.nextTurn();
      if (engine.finished) break;
      if (!actorId) continue;
      const actor = engine.getUnit(actorId);
      if (!actor) continue;
      const action = engine.autoAction(actorId, actor.side === 'ally' ? strategyRef.current : 'default');
      engine.execute(actorId, action.skillIndex, action.targetIds);
    }
    setTurnNo(engine.turnCount);
    finishBattle(engine.victory, engine.turnCount, token);
  };

  const retry = () => {
    if (!meta || retryBusyRef.current) return;
    const cost = stageCost(meta.mode, meta.id);
    if (cost > 0) {
      const ok = useGame.getState().spendStamina(cost);
      if (!ok) {
        playSfx('error');
        toast('体力不足，无法再次挑战', 'error');
        return;
      }
    }
    retryBusyRef.current = true;
    playSfx('confirm');
    retryBattle();
  };

  // ==================== 渲染数据 ====================

  const engine = engineRef.current;
  const allyUnits = Object.values(views).filter((u) => u.side === 'ally');
  const enemyUnits = Object.values(views).filter((u) => u.side === 'enemy');
  // 行动条去重：每个单位只占一个位置（按首次行动顺序），并附带当前行动条进度与速度
  const orderRaw = engine ? engine.predictOrder(24) : [];
  const order: string[] = [];
  for (const id of orderRaw) {
    if (!order.includes(id)) order.push(id);
    if (order.length >= 6) break;
  }
  const atbMap: Record<string, { atb: number; spd: number }> = {};
  for (const a of engine ? engine.atbSnapshot() : []) atbMap[a.id] = { atb: a.atb, spd: a.spd };
  const cost = meta ? stageCost(meta.mode, meta.id) : 0;
  const staminaNow = useGame.getState().resources.stamina;
  const statMax = {
    damage: Math.max(1, ...(result?.stats.map((s) => s.damage) ?? [])),
    healing: Math.max(1, ...(result?.stats.map((s) => s.healing) ?? [])),
    taken: Math.max(1, ...(result?.stats.map((s) => s.taken) ?? [])),
  };

  const tutorialActive = showTutorial && !auto && phase === 'input';

  const renderUnit = (u: UnitView) => {
    const selectable = !!targetMode && phase === 'input' && u.side === targetMode.side && u.alive;
    const hpPct = u.maxHp > 0 ? Math.max(0, Math.min(100, (u.hp / u.maxHp) * 100)) : 0;
    const hpClass = hpPct <= 25 ? 'crit' : hpPct <= 50 ? 'low' : '';
    const shownStatuses = u.statuses.filter((s) => s.id !== 'SHIELD').slice(0, 4);
    const hasShield = u.statuses.some((s) => s.id === 'SHIELD') && u.shield > 0;
    const shieldPct = u.maxHp > 0 ? Math.min(100, (u.shield / u.maxHp) * 100) : 0;
    const unitFloats = floats.filter((f) => f.unitId === u.id);
    const fx = fxType[u.id];
    const fxClass = fx === 'hit' ? 'hit' : fx === 'act' ? (u.side === 'ally' ? 'act-ally' : 'act-enemy') : '';
    const spriteAnim = fx === 'hit' ? 'hit' : fx === 'act' ? 'attack' : 'idle';
    const bu = engine?.getUnit(u.id);
    // 敌方威胁标记：治疗 / 辅助（选目标时尤其醒目）
    const threat = u.side === 'enemy' && bu ? unitThreat(bu) : null;
    // 选目标时的属性克制标记（按当前行动者属性对比目标属性）
    let advMark: 'up' | 'down' | null = null;
    if (selectable && targetMode?.side === 'enemy' && inputActor) {
      const adv = getAdvantage(inputActor.element, u.element);
      if (adv === 'up') advMark = 'up';
      else if (adv === 'down') advMark = 'down';
    }
    return (
      <div
        key={u.id}
        className={`unit ${u.side} ${u.isBoss ? 'boss' : ''} ${u.alive ? '' : 'dead'} ${actingId === u.id && phase !== 'ended' ? 'acting' : ''} ${selectable ? 'selectable' : ''} ${selectable && tutorialActive ? 'tut-target' : ''} ${threat ? `threat-${threat}` : ''} ${advMark ? `adv-${advMark}` : ''}`}
        data-testid={`unit-${u.id}`}
        onClick={() => onUnitClick(u.id)}
      >
        <div className="unit-info">
          <div className="unit-name">
            {u.isBoss && <span className="unit-boss-tag">BOSS</span>}
            {u.name} Lv.{u.level}
          </div>
          <div className={`unit-hp ${hpClass}`}>
            <i style={{ width: `${hpPct}%` }} />
            {hasShield && <span className="unit-shield" style={{ width: `${Math.min(100, hpPct + shieldPct)}%` }} />}
          </div>
          {hasShield && <div className="unit-shield-num">盾{Math.round(u.shield)}</div>}
        </div>
        {threat && (
          <span
            className={`unit-threat ${threat}`}
            data-testid={`unit-threat-${u.id}`}
            title={threat === 'heal' ? '治疗单位：优先集火' : '辅助单位：优先集火'}
          >
            {threat === 'heal' ? '治疗' : '辅助'}
          </span>
        )}
        {advMark && (
          <span
            className={`unit-adv ${advMark}`}
            data-testid={`unit-adv-${u.id}`}
            title={advMark === 'up' ? `属性克制：${ELEMENTS[inputActor!.element].name} 克 ${ELEMENTS[u.element].name}` : `被克制：${ELEMENTS[u.element].name} 克 ${ELEMENTS[inputActor!.element].name}`}
          >
            {advMark === 'up' ? '▲克制' : '▼被克'}
          </span>
        )}
        <div className="unit-tags">
          {shownStatuses.map((s) => {
            const st = STATUS_META[s.id];
            return (
              <span
                key={s.id}
                className={`unit-tag ${st.kind}`}
                style={{ ['--tc' as string]: st.color } as CSSProperties}
                title={`${st.name}（剩余 ${s.turns} 回合）`}
              >
                <Icon name={st.icon} size={11} />
              </span>
            );
          })}
        </div>
        <div key={fxKeys[u.id] ?? 0} className={`unit-sprite ${fxClass}`}>
          <Sprite speciesId={u.speciesId} scale={u.isBoss ? 5 : 4} anim={spriteAnim} />
        </div>
        {unitFloats.map((f) => (
          <span
            key={f.key}
            className={`unit-float ${f.kind}`}
            style={{
              marginLeft: f.offset,
              animationDelay: `${f.delay}ms`,
              ...(f.element ? elementVars(f.element) : {}),
            }}
          >
            {f.text}
          </span>
        ))}
      </div>
    );
  };

  const inputActor = inputState ? views[inputState.actorId] : undefined;
  const previewIndex = inputState
    ? targetMode
      ? targetMode.skillIndex
      : hoverSkill !== null && inputState.skills[hoverSkill]
        ? hoverSkill
        : pendingSkill ?? descIndex
    : 0;
  const activeSkill = inputState ? inputState.skills[previewIndex] ?? inputState.skills[0] : undefined;
  const activeSkillIndex = inputState ? previewIndex : 0;
  const showInput = phase === 'input' && !!inputState;
  const hintText = targetMode
    ? targetMode.side === 'enemy'
      ? '请选择一名敌人作为目标'
      : '请选择一名友方作为目标'
    : pendingSkill !== null
      ? '再次点击技能确认释放（或点选其他技能查看说明）'
      : '点选技能查看说明';

  return (
    <div
      className={`battle theme-${theme}`}
      data-testid="battle-screen"
      style={{ ['--battle-bg' as string]: `url(${BATTLE_BG[theme]})` } as CSSProperties}
    >
      {/* 场景背景与环境粒子 */}
      <div className="battle-scene" aria-hidden="true" />
      <div className="battle-ambient" aria-hidden="true">
        {ambient.map((p, i) => (
          <i
            key={i}
            className={`amb amb-${p.kind}`}
            style={
              {
                left: `${p.left}%`,
                top: `${p.top}%`,
                width: p.size,
                height: p.size,
                animationDuration: `${p.dur}ms`,
                animationDelay: `${p.delay}ms`,
                ['--drift' as string]: `${p.drift}px`,
              } as CSSProperties
            }
          />
        ))}
      </div>

      {/* 顶部栏 */}
      <div className="battle-top-wrap" ref={topWrapRef}>
        <div className="battle-top">
          <div className="battle-wave grow">
            第 {waveInfo.wave}/{waveInfo.total} 波
            <small>
              {meta ? stageTitle(meta.mode, meta.id) : ''}
              {waveInfo.boss ? ' · BOSS' : ''}
              <span className="battle-turn" data-testid="battle-turn"> · 回合 {turnNo}</span>
            </small>
          </div>
          <button
            type="button"
            className={`battle-ctrl ${auto ? 'on' : ''}${autoTip && !auto ? ' tut-hint' : ''}`}
            data-testid="battle-auto"
            onClick={toggleAuto}
            title="自动战斗托管"
          >
            <Icon name="auto" size={14} /> 自动 {auto ? '开' : '关'}
          </button>
          {auto && (
            <button
              type="button"
              className={`battle-ctrl strategy${strategyMenuOpen ? ' open' : ''}`}
              data-testid="battle-strategy"
              onClick={() => setStrategyMenuOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={strategyMenuOpen}
              title={`自动策略：${AUTO_STRATEGY_META[autoStrategy].label}（${AUTO_STRATEGY_META[autoStrategy].desc}）`}
            >
              策略·{AUTO_STRATEGY_META[autoStrategy].short}
            </button>
          )}
          <button
            type="button"
            className="battle-ctrl"
            data-testid="battle-speed"
            onClick={cycleSpeed}
            title={`当前倍速 ×${speed}，点击切换（×1 → ×2 → ×3）`}
            aria-label={`当前倍速 ×${speed}`}
          >
            <Icon name="speed" size={14} /> ×{speed}
          </button>
          {phase !== 'ended' && (
            <button
              type="button"
              className="battle-ctrl"
              data-testid="battle-skip"
              onClick={skipBattle}
              title="跳过演出：按当前自动策略快速模拟到结束并结算"
            >
              <Icon name="speed" size={14} /> 跳过
            </button>
          )}
          <button type="button" className="battle-ctrl" data-testid="battle-retreat" onClick={retreat} title="撤退">
            <Icon name="back" size={14} /> 撤退
          </button>
        </div>
        {auto && strategyMenuOpen && (
          <div className="strategy-menu" data-testid="strategy-menu" role="menu" aria-label="自动战斗策略">
            {AUTO_STRATEGIES.map((st) => {
              const info = AUTO_STRATEGY_META[st];
              const active = autoStrategy === st;
              return (
                <button
                  key={st}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  className={`strategy-opt${active ? ' active' : ''}`}
                  data-testid={`strategy-opt-${st}`}
                  onClick={() => selectStrategy(st)}
                >
                  <span className="so-label">{info.label}</span>
                  <span className="so-desc">{info.desc}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 行动顺序 */}
      <div className="turn-order">
        <span className="to-label">行动</span>
        {order.length === 0 && <span className="fs10 t-dim">—</span>}
        {order.map((id, i) => {
          const v = views[id];
          const bu = engine?.getUnit(id);
          const spId = v?.speciesId ?? bu?.speciesId;
          const side = v?.side ?? bu?.side;
          const cdLeft = bu ? Math.max(0, ...bu.cooldowns) : 0;
          const atb = atbMap[id];
          if (!spId) return null;
          return (
            <div
              key={id}
              className={`to-chip ${side === 'ally' ? 'ally' : 'enemy'} ${i === 0 ? 'first' : ''}`}
              data-testid={`to-chip-${id}`}
              title={`${v?.name ?? bu?.name ?? ''} · 速度 ${atb ? Math.round(atb.spd) : '-'} · 行动条 ${Math.round((atb?.atb ?? 0) * 100)}%${cdLeft > 0 ? `（技能冷却剩余 ${cdLeft} 回合）` : ''}`}
            >
              <Sprite speciesId={spId} scale={2} />
              <span className="to-spd">{atb ? Math.round(atb.spd) : '—'}</span>
              <span className="to-atb" aria-hidden="true">
                <i style={{ width: `${Math.round((atb?.atb ?? 0) * 100)}%` }} />
              </span>
              {cdLeft > 0 && (
                <span className="to-cd" data-testid="to-cd" data-cd={cdLeft}>
                  <span className="to-cd-num" data-testid={`battle-to-cd-${id}`}>
                    {cdLeft}
                  </span>
                </span>
              )}
            </div>
          );
        })}
        <span className="fs10 t-dim" style={{ marginLeft: 'auto', flexShrink: 0 }}>
          {auto ? '自动中' : '手动'}
        </span>
      </div>

      {/* 战场 */}
      <div className="battle-field" ref={fieldRef}>
        {autoTip && !auto && phase !== 'ended' && (
          <div className="battle-auto-tip" data-testid="battle-auto-tip" role="status">
            <span>觉得手动操作累？点顶部『自动』可托管战斗（自动时还能切换策略）</span>
            <button type="button" data-testid="battle-auto-tip-close" onClick={() => setAutoTip(false)}>
              知道了
            </button>
          </div>
        )}
        <div className="battle-side enemy">{enemyUnits.map(renderUnit)}</div>
        <div className="battle-side ally">{allyUnits.map(renderUnit)}</div>

        <BattleFxLayer items={fx} />

        {banner && (
          <div
            key={banner.key}
            className={`battle-banner ${banner.kind}`}
            data-testid="battle-banner"
            style={banner.element ? elementVars(banner.element) : undefined}
          >
            <div className="bb-name">
              {banner.icon && <Icon name={banner.icon} size={18} className="bb-icon" />}
              {banner.title}
            </div>
            {banner.sub && <div className="bb-sub">{banner.sub}</div>}
          </div>
        )}
      </div>

      {/* 底部操作区 */}
      <div className="battle-bottom">
        {showInput && inputState && inputActor && (
          <>
            {tutorialActive && (
              <div className="battle-tutorial" data-testid="battle-tutorial">
                {targetMode
                  ? targetMode.side === 'enemy'
                    ? '点击高亮敌人选择目标；点『取消』可重选技能'
                    : '点击高亮友方选择目标；点『取消』可重选技能'
                  : '① 点选技能查看说明（再点一次确认释放） → ② 点选高亮目标'}
              </div>
            )}
            <div className="battle-actor">
              <span className="ba-name">{inputActor.name}</span>
              <span className="ba-hint">{hintText}</span>
              {targetMode && (
                <button
                  type="button"
                  className="battle-cancel"
                  data-testid="battle-cancel-target"
                  onClick={() => {
                    sfx('cancel');
                    setTargetMode(null);
                  }}
                >
                  取消目标
                </button>
              )}
            </div>
            <div className="battle-desc">
              {activeSkill ? (
                <>
                  <b>【{activeSkill.name}】</b>
                  {activeSkill.aoe ? '（群体）' : activeSkill.side === 'self' ? '（自身）' : ''} {activeSkill.desc}
                  {activeSkill.cooldown > 0 &&
                    ((inputState.cooldowns[activeSkillIndex] ?? 0) > 0 ? (
                      <span className="skill-cd-tip cooling" data-testid="skill-cd-state">
                        冷却中 · 还剩 {inputState.cooldowns[activeSkillIndex]} 回合
                      </span>
                    ) : (
                      <span className="skill-cd-tip ready" data-testid="skill-cd-state">
                        冷却 {activeSkill.cooldown} 回合 · 就绪
                      </span>
                    ))}
                  {!targetMode && pendingSkill !== null && activeSkillIndex === pendingSkill && (
                    <span className="skill-confirm-tip" data-testid="skill-confirm-tip">
                      　再次点击「{activeSkill.name}」确认释放
                    </span>
                  )}
                </>
              ) : (
                '选择技能'
              )}
            </div>
            <div className="skill-bar">
              {inputState.skills.map((sk, i) => {
                const cd = inputState.cooldowns[i] ?? 0;
                const disabled = cd > 0;
                const selected = targetMode?.skillIndex === i || (descIndex === i && !disabled);
                const pending = pendingSkill === i && !targetMode;
                const cdDeg = disabled ? Math.round((cd / Math.max(1, sk.cooldown)) * 360) : 0;
                return (
                  <button
                    key={sk.id}
                    type="button"
                    className={`skill-btn ${selected ? 'selected' : ''}${pending ? ' pending' : ''}${disabled ? ' cooling' : ''}${disabled && descIndex === i ? ' inspecting' : ''}${tutorialActive && !targetMode && !disabled ? ' tut-hint' : ''}`}
                    aria-disabled={disabled || undefined}
                    data-testid={`skill-${i}`}
                    data-cd={cd}
                    data-preview={hoverSkill === i && !disabled ? 'on' : undefined}
                    onMouseEnter={() => setHoverSkill(i)}
                    onMouseLeave={() => setHoverSkill((h) => (h === i ? null : h))}
                    onFocus={() => setHoverSkill(i)}
                    onBlur={() => setHoverSkill((h) => (h === i ? null : h))}
                    onClick={() => onSkillClick(i)}
                  >
                    <span className="sb-icon" style={{ ['--cd-deg' as string]: `${cdDeg}deg` }}>
                      <Icon name={sk.icon} size={22} />
                      {disabled && <span className="sb-cd-sweep" aria-hidden="true" />}
                      {disabled && <span className="sb-cd-ring" aria-hidden="true" />}
                    </span>
                    <span className="sb-name">{sk.name}</span>
                    {cd > 0 ? (
                      <span className={`sb-cd${cd === 1 ? ' last' : ''}`}>剩{cd}</span>
                    ) : sk.cooldown > 0 ? (
                      <span className="sb-cd ready">CD{sk.cooldown}</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </>
        )}

        {phase === 'running' && (
          <div className="battle-waiting">
            <span>
              {actingId
                ? `${views[actingId]?.name ?? (auto ? '灵兽' : '敌人')} 行动中`
                : auto
                  ? '自动战斗中'
                  : '战斗进行中'}
              <span className="dots" />
            </span>
          </div>
        )}

        {phase === 'ended' && !result && (
          <div className="battle-waiting">
            <span>结算中<span className="dots" /></span>
          </div>
        )}

        {phase === 'ended' && result && (
          <div className="battle-waiting">
            <span className="t-gold">战斗结束</span>
          </div>
        )}
      </div>

      {/* 结算 */}
      {result && (
        <div className="result-overlay" data-testid="battle-result">
          <div className={`result-panel ${result.scoreMode || result.victory ? 'victory' : 'defeat'}`}>
            <div className="result-head">
              <div className="result-title" data-testid="result-title">
                {result.scoreMode ? '计分结算' : result.victory ? '战斗胜利' : '挑战失败'}
              </div>
              {result.scoreMode ? (
                <div className="result-score-box" data-testid="result-score-box">
                  <div className="fs11 t-muted">本次得分（对 BOSS 造成的总伤害）</div>
                  <div className="result-score-num" data-testid="result-score">
                    {formatNum(result.score ?? 0)}
                  </div>
                  {result.timedOut && <div className="fs10 t-dim">8 回合限时结束</div>}
                </div>
              ) : result.victory ? (
                <>
                  <div className="result-stars">
                    {[0, 1, 2].map((i) => (
                      <span
                        key={i}
                        className={`${i < result.stars ? 'result-star-pop' : 'off'}`}
                        style={{ animationDelay: `${0.25 + i * 0.18}s` }}
                      >
                        ★
                      </span>
                    ))}
                  </div>
                  <div className="fs10 t-dim mt4" data-testid="result-star-rule">
                    星级标准：全员存活 3★ · 存活不少于半数 2★ · 至少 1 只存活 1★
                  </div>
                </>
              ) : (
                <div className="fs11 t-muted mt4">灵兽们都尽力了……调整阵容再来一次吧</div>
              )}
              <div className="fs11 t-muted mt4">
                {meta ? stageTitle(meta.mode, meta.id) : ''} · {result.scoreMode ? `行动 ${result.turns} 次` : `回合 ${result.turns}`} · 存活{' '}
                {result.survivors}/{result.totalAllies}
              </div>
            </div>
            <div className="result-body">
              {result.mvp && (
                <div className="result-mvp">
                  <Sprite speciesId={result.mvp.speciesId} scale={4} size={40} />
                  <div className="grow">
                    <div className="fs11 t-gold">本场 MVP</div>
                    <div className="fs12">{result.mvp.name}</div>
                  </div>
                  <div className="tr">
                    <div className="fs10 t-muted">造成伤害</div>
                    <div className="t-gold bold">{formatNum(result.mvp.damage)}</div>
                  </div>
                </div>
              )}
              {result.stats.length > 0 && (
                <div className="result-stats" data-testid="result-stats">
                  <div className="rs-title">
                    <span className="fs11 t-gold">战斗统计</span>
                    <span className="rs-legend">
                      <i className="dmg" />
                      伤害
                      <i className="heal" />
                      治疗
                      <i className="taken" />
                      承伤
                    </span>
                  </div>
                  {result.stats.map((s) => (
                    <div key={s.unitId} className="rs-row">
                      <div className="rs-top">
                        <span className="rs-name">
                          {s.name}
                          {s.damage > 0 && s.damage === statMax.damage && (
                            <span className="rs-badge dmg" data-testid={`rs-badge-dmg-${s.unitId}`}>输出</span>
                          )}
                          {s.healing > 0 && s.healing === statMax.healing && (
                            <span className="rs-badge heal" data-testid={`rs-badge-heal-${s.unitId}`}>治疗</span>
                          )}
                          {s.taken > 0 && s.taken === statMax.taken && (
                            <span className="rs-badge taken" data-testid={`rs-badge-taken-${s.unitId}`}>承伤</span>
                          )}
                        </span>
                        <span className="rs-vals">
                          <b className="dmg">{formatNum(Math.round(s.damage))}</b>
                          <b className="heal">{formatNum(Math.round(s.healing))}</b>
                          <b className="taken">{formatNum(Math.round(s.taken))}</b>
                        </span>
                      </div>
                      <div className="rs-bars">
                        <span className="rs-bar">
                          <i className="dmg" style={{ width: `${(s.damage / statMax.damage) * 100}%` }} />
                        </span>
                        <span className="rs-bar">
                          <i className="heal" style={{ width: `${(s.healing / statMax.healing) * 100}%` }} />
                        </span>
                        <span className="rs-bar">
                          <i className="taken" style={{ width: `${(s.taken / statMax.taken) * 100}%` }} />
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {result.setEffects && result.setEffects.length > 0 && (
                <div className="result-sets fs10 t-muted" data-testid="result-sets">
                  <span className="t-gold">本场套装生效：</span>
                  {result.setEffects.map((se) => (
                    <span key={se.name} className="rs-set-item">
                      {se.name}（{se.effect}）
                    </span>
                  ))}
                </div>
              )}
              {result.scoreMode ? (
                <div className="panel tight dark" data-testid="result-weekly">
                  <div className="row between fs11 mb4">
                    <span className="t-muted">本周最高分</span>
                    <span className="t-gold bold" data-testid="result-best-score">
                      {formatNum(result.bestScore ?? 0)}
                    </span>
                  </div>
                  {result.newTiers && result.newTiers.length > 0 && result.weeklyReward ? (
                    <div data-testid="result-weekly-tiers">
                      <div className="fs11 t-gold mb4">
                        达成档位：
                        {result.newTiers
                          .map((i) => WEEKLY_SCORE_TIERS[i]?.label)
                          .filter(Boolean)
                          .join('、')}
                      </div>
                      <div className="fs11 t-cyan">{weeklyRewardText(result.weeklyReward)}</div>
                    </div>
                  ) : (
                    <div className="fs11 t-dim">本次未达成新档位；已达成档位的奖励会在达标时自动发放。</div>
                  )}
                  <div className="fs10 t-dim mt6" style={{ lineHeight: 1.5 }}>
                    档位：{WEEKLY_SCORE_TIERS.map((t) => t.score).join(' / ')} 分；每周一 0 点重置最高分与档位。
                  </div>
                </div>
              ) : result.victory && result.summary ? (
                <RewardList summary={result.summary} />
              ) : (
                <div className="panel tight dark">
                  <div className="fs12 t-gold mb6">挑战建议</div>
                  <div className="fs11 t-muted" style={{ lineHeight: 1.7 }}>
                    · 在「灵兽」中使用灵露提升等级，满级后升星突破
                    <br />
                    · 在「符文」中强化符文，或点击灵兽详情的「一键配装」
                    <br />
                    · 注意属性克制：火克风、风克水、水克火，光暗互克
                    <br />
                    · 带上治疗/护盾辅助，或使用「自动战斗」多尝试几次
                  </div>
                  <div className="row gap6 mt8">
                    <Btn
                      size="sm"
                      grow
                      variant="secondary"
                      testId="defeat-go-upgrade"
                      onClick={() => {
                        const t = teamMonsters(useGame.getState());
                        const ui = useUi.getState();
                        leaveBattle();
                        ui.setTab('monsters');
                        if (t[0]) ui.openMonster(t[0].id);
                      }}
                    >
                      <Icon name="up" size={13} /> 一键去强化
                    </Btn>
                    <Btn
                      size="sm"
                      grow
                      variant="secondary"
                      testId="defeat-go-runes"
                      onClick={() => {
                        leaveBattle();
                        useUi.getState().setTab('runes');
                      }}
                    >
                      <Icon name="rune" size={13} /> 强化符文
                    </Btn>
                  </div>
                </div>
              )}
            </div>
            <div className="result-foot">
              <Btn variant="ghost" grow onClick={leaveBattle} testId="result-leave">
                返回
              </Btn>
              <Btn grow sfx={null} onClick={retry} testId="result-retry">
                <Icon name="swap" size={15} /> 再次挑战{cost > 0 ? `（${cost} 体力）` : ''}
              </Btn>
            </div>
            {cost > 0 && staminaNow < cost && (
              <div className="fs10 t-red tc" style={{ padding: '4px 8px 8px', background: '#1a143c' }}>
                当前体力 {staminaNow}，不足以再次挑战
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
