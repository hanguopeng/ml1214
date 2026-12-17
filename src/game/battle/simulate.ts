import { BattleEngine } from './engine';
import type { BattleConfig, BattleUnitInput } from './types';

export interface SimResult {
  victory: boolean;
  turns: number;
  survivors: number;
  mvp?: { unitId: string; speciesId: string; name: string; damage: number };
  actions: number;
  timedOut: boolean;
  engine: BattleEngine;
}

/** 无动画快速模拟整场战斗（双方均由 AI 操作），用于扫荡与数值测试 */
export function simulateBattle(
  config: BattleConfig,
  options: { maxActions?: number; seed?: number } = {}
): SimResult {
  const maxActions = options.maxActions ?? 500;
  const engine = new BattleEngine({
    ...config,
    seed: options.seed ?? config.seed ?? Math.floor(Math.random() * 0x7fffffff),
  });
  let actions = 0;
  let guard = 0;
  while (!engine.finished && actions < maxActions && guard < maxActions * 20 + 100) {
    guard++;
    const { actorId } = engine.nextTurn();
    if (engine.finished) break;
    if (!actorId) continue;
    const action = engine.autoAction(actorId);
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

export function cloneUnitInputs(units: BattleUnitInput[]): BattleUnitInput[] {
  return units.map((u) => ({ ...u, skills: u.skills.map((s) => ({ ...s })) }));
}
