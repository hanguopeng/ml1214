import { BattleEngine } from './engine';
import type { BattleConfig, BattleUnitInput } from './types';
import type { AutoStrategy } from '../types';

export interface SimResult {
  victory: boolean;
  turns: number;
  survivors: number;
  mvp?: { unitId: string; speciesId: string; name: string; damage: number };
  actions: number;
  timedOut: boolean;
  engine: BattleEngine;
}

export interface SimOptions {
  maxActions?: number;
  /** 行动次数上限（与 maxActions 同口径，按 engine.turnCount 计；用于周常计分关限时） */
  maxTurns?: number;
  seed?: number;
  /** 我方自动策略（敌方始终 default） */
  strategy?: AutoStrategy;
}

/** 无动画快速模拟整场战斗（双方均由 AI 操作），用于扫荡与数值测试 */
export function simulateBattle(config: BattleConfig, options: SimOptions = {}): SimResult {
  const maxActions = Math.min(options.maxActions ?? 500, options.maxTurns ?? Number.MAX_SAFE_INTEGER);
  const strategy = options.strategy ?? 'default';
  const engine = new BattleEngine({
    ...config,
    seed: options.seed ?? config.seed ?? Math.floor(Math.random() * 0x7fffffff),
  });
  let actions = 0;
  let guard = 0;
  while (!engine.finished && actions < maxActions && engine.turnCount < maxActions && guard < maxActions * 20 + 100) {
    guard++;
    const { actorId } = engine.nextTurn();
    if (engine.finished) break;
    if (!actorId) continue;
    const actor = engine.getUnit(actorId);
    const action = engine.autoAction(actorId, actor?.side === 'ally' ? strategy : 'default');
    engine.execute(actorId, action.skillIndex, action.targetIds);
    actions++;
  }
  const timedOut = !engine.finished;
  return {
    victory: engine.finished && engine.victory,
    turns: engine.turnCount,
    survivors: engine.aliveUnits('ally').length,
    mvp: engine.getMvp(),
    actions,
    timedOut,
    engine,
  };
}

/** 周常计分关得分：我方对敌方造成的总伤害（`engine.unitStats` 的 taken 合计） */
export function weeklyDamageScore(engine: BattleEngine): number {
  let total = 0;
  for (const u of engine.allUnits()) {
    if (u.side !== 'enemy') continue;
    total += engine.unitStats[u.id]?.taken ?? 0;
  }
  return Math.round(total);
}

export function cloneUnitInputs(units: BattleUnitInput[]): BattleUnitInput[] {
  return units.map((u) => ({ ...u, skills: u.skills.map((s) => ({ ...s })) }));
}
