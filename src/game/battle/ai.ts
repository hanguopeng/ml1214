import type { AutoStrategy, EffectScope, SkillDef, SkillEffect } from '../types';
import type { AutoAction, BattleUnit } from './types';
import { estimateDamage, getAdvantage, getAtk } from './calc';
import { clamp, type Rng } from '../rng';

/** 自动战斗策略的展示信息与循环顺序 */
export const AUTO_STRATEGIES: AutoStrategy[] = ['default', 'burst', 'heal', 'hold', 'focus'];
export const AUTO_STRATEGY_META: Record<AutoStrategy, { label: string; short: string; desc: string }> = {
  default: { label: '默认', short: '默认', desc: '综合评分，冷却中的大招略加权' },
  burst: { label: '优先大招', short: '大招', desc: '冷却技能可用时优先释放' },
  heal: { label: '优先治疗', short: '治疗', desc: '队友血量越低越优先治疗 / 护盾' },
  hold: { label: '保留技能', short: '保留', desc: '平时普攻攒招，仅危急时释放治疗大招' },
  focus: { label: '优先集火', short: '集火', desc: '优先攻击敌方治疗与辅助，尽快击杀关键目标' },
};

/** 判断单位威胁类型：治疗 > 辅助 > 无（用于目标选择标记与自动集火） */
export function unitThreat(u: BattleUnit): 'heal' | 'support' | null {
  const hasHeal = u.skills.some((sk) => sk.effects.some((e) => e.type === 'heal'));
  if (hasHeal) return 'heal';
  const hasSupport = u.skills.some(
    (sk) =>
      sk.side === 'ally' &&
      sk.effects.some((e) => e.type === 'shield' || e.type === 'cleanse' || e.type === 'atb' || e.type === 'status')
  );
  return hasSupport ? 'support' : null;
}

export interface AutoView {
  aliveUnits(side: 'ally' | 'enemy'): BattleUnit[];
  getUnit(id: string): BattleUnit | undefined;
}

function resolveScope(
  scope: EffectScope,
  actor: BattleUnit,
  primary: BattleUnit[],
  view: AutoView
): BattleUnit[] {
  const enemies = () => view.aliveUnits(actor.side === 'ally' ? 'enemy' : 'ally');
  const allies = () => view.aliveUnits(actor.side);
  switch (scope) {
    case 'targets':
      return primary.filter((t) => t.alive);
    case 'allEnemies':
      return enemies();
    case 'allAllies':
      return allies();
    case 'otherAllies':
      return allies().filter((u) => u.id !== actor.id);
    case 'self':
      return actor.alive ? [actor] : [];
    case 'randomEnemy':
      return enemies();
    case 'lowestAlly': {
      const list = allies().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
      return list.length ? [list[0]] : [];
    }
  }
}

function scoreStatusOnTarget(
  actor: BattleUnit,
  target: BattleUnit,
  eff: Extract<SkillEffect, { type: 'status' }>
): number {
  const existing = target.statuses[eff.status];
  if (eff.status === 'SHIELD') return 0;
  if (existing) return 8;
  switch (eff.status) {
    case 'ATK_UP':
      return 180 + 0.22 * getAtk(actor);
    case 'CRIT_UP':
      return 170;
    case 'DEF_UP':
      return 150;
    case 'SPD_UP':
      return 140;
    case 'ATK_DOWN': {
      const chance = clamp(eff.chance * (1 + actor.acc / 100) / (1 + target.res / 100), 0, 1);
      return 220 * chance;
    }
    case 'DEF_DOWN': {
      const chance = clamp(eff.chance * (1 + actor.acc / 100) / (1 + target.res / 100), 0, 1);
      return 300 * chance;
    }
    case 'SPD_DOWN': {
      const chance = clamp(eff.chance * (1 + actor.acc / 100) / (1 + target.res / 100), 0, 1);
      return 150 * chance;
    }
    case 'STUN':
    case 'FREEZE': {
      if (target.statuses.STUN || target.statuses.FREEZE) return 10;
      const chance = clamp(eff.chance * (1 + actor.acc / 100) / (1 + target.res / 100), 0, 1);
      return 430 * chance * (target.isBoss ? 0.7 : 1);
    }
    case 'BURN':
    case 'POISON': {
      const chance = clamp(eff.chance * (1 + actor.acc / 100) / (1 + target.res / 100), 0, 1);
      return 135 * chance * (eff.turns >= 2 ? 1.2 : 0.7);
    }
  }
}

function scoreEffect(
  eff: SkillEffect,
  actor: BattleUnit,
  primary: BattleUnit[],
  view: AutoView,
  focusWeight = 0.2
): number {
  const targets = resolveScope(eff.scope, actor, primary, view).filter((t) => t.alive);
  if (targets.length === 0) return 0;
  switch (eff.type) {
    case 'damage': {
      const hits = eff.hits ?? 1;
      let total = 0;
      if (eff.scope === 'randomEnemy') {
        const enemies = view.aliveUnits(actor.side === 'ally' ? 'enemy' : 'ally');
        if (!enemies.length) return 0;
        const avg =
          enemies.reduce(
            (s, t) =>
              s +
              estimateDamage(actor, t, eff.mult, eff.ignoreDef ?? 0, eff.bonusMissingHp ?? 0, eff.targetMaxHpPct ?? 0),
            0
          ) / enemies.length;
        total = avg * hits;
      } else {
        for (const t of targets) {
          let one = estimateDamage(
            actor,
            t,
            eff.mult,
            eff.ignoreDef ?? 0,
            eff.bonusMissingHp ?? 0,
            eff.targetMaxHpPct ?? 0
          );
          one *= hits;
          // 优先击杀 / 优先克制 / 优先残血
          const effectiveHp = t.hp + (t.statuses.SHIELD?.value ?? 0);
          if (one >= effectiveHp) total += one * 1.5 + t.maxHp * 0.25;
          else total += one;
          const adv = getAdvantage(actor.element, t.element);
          if (adv === 'up') total += one * 0.12;
          else if (adv === 'down') total -= one * 0.08;
          // 优先集火敌方治疗 / 辅助：越高的 focusWeight 越倾向先击杀关键目标
          const threat = unitThreat(t);
          if (threat === 'heal') total += one * focusWeight * 1.6 + t.maxHp * focusWeight * 0.6;
          else if (threat === 'support') total += one * focusWeight * 0.8;
          if (eff.reduceAtb) total += eff.reduceAtb * 500 * (0.4 + t.atb / 1000);
        }
      }
      if (eff.lifesteal) {
        const missing = actor.maxHp - actor.hp;
        total += Math.min(missing, total * eff.lifesteal) * 0.7;
      }
      return Math.max(0, total);
    }
    case 'heal': {
      let total = 0;
      for (const t of targets) {
        const amount = getAtk(actor) * (eff.atkPct ?? 0) + actor.maxHp * (eff.hpPct ?? 0) + (eff.flat ?? 0);
        const missing = Math.max(0, t.maxHp - t.hp);
        const effective = Math.min(missing, amount);
        total += effective;
        if (effective < t.maxHp * 0.04) total += 5;
      }
      return total;
    }
    case 'shield': {
      let total = 0;
      for (const t of targets) {
        const amount = getAtk(actor) * (eff.atkPct ?? 0) + actor.maxHp * (eff.hpPct ?? 0);
        const missingFrac = 1 - t.hp / t.maxHp;
        total += amount * (0.75 + missingFrac * 0.6);
        if (t.statuses.SHIELD) total *= 0.35;
      }
      return total;
    }
    case 'status': {
      let total = 0;
      for (const t of targets) {
        total += scoreStatusOnTarget(actor, t, eff);
      }
      if (eff.scope === 'allAllies' || eff.scope === 'allEnemies') total *= 0.92;
      return total;
    }
    case 'strip': {
      let total = 0;
      for (const t of targets) {
        let buffs = 0;
        for (const id of ['ATK_UP', 'DEF_UP', 'SPD_UP', 'CRIT_UP', 'SHIELD'] as const) {
          if (t.statuses[id]) buffs++;
        }
        total += Math.min(buffs, eff.count) * 130;
      }
      return total;
    }
    case 'cleanse': {
      let total = 0;
      for (const t of targets) {
        let debuffs = 0;
        for (const id of ['ATK_DOWN', 'DEF_DOWN', 'SPD_DOWN', 'STUN', 'FREEZE', 'BURN', 'POISON'] as const) {
          if (t.statuses[id]) debuffs += id === 'STUN' || id === 'FREEZE' ? 2 : 1;
        }
        const removed = eff.count === undefined ? debuffs : Math.min(debuffs, eff.count);
        total += removed * 120;
      }
      return total;
    }
    case 'atb': {
      let total = 0;
      for (const t of targets) {
        if (eff.delta > 0) {
          total += eff.delta * 650 * (1 - t.atb / 1000) * 1.4;
        } else {
          total += -eff.delta * 620 * (0.45 + t.atb / 1000);
        }
      }
      return total * (eff.chance ?? 1);
    }
  }
}

function scoreSkill(
  actor: BattleUnit,
  skill: SkillDef,
  primary: BattleUnit[],
  view: AutoView,
  focusWeight = 0.2
): number {
  let score = 0;
  for (const eff of skill.effects) {
    score += scoreEffect(eff, actor, primary, view, focusWeight);
  }
  return score;
}

/** 按自动战斗策略对技能评分做加权（default 保持旧版行为：冷却大招 ×1.06） */
function strategyMultiplier(
  skill: SkillDef,
  actor: BattleUnit,
  view: AutoView,
  strategy: AutoStrategy
): number {
  const isBig = skill.cooldown > 0;
  const isHeal = skill.effects.some((e) => e.type === 'heal');
  const isSupport = skill.effects.some(
    (e) => e.type === 'shield' || e.type === 'cleanse' || e.type === 'status' || e.type === 'atb'
  );
  const lowestAllyHp = () => {
    const allies = view.aliveUnits(actor.side);
    if (allies.length === 0) return 1;
    return allies.reduce((m, u) => Math.min(m, u.maxHp > 0 ? u.hp / u.maxHp : 1), 1);
  };

  switch (strategy) {
    case 'burst':
      if (isBig) return 1.4;
      return isHeal ? 0.98 : 1;
    case 'heal': {
      if (!isHeal && !isSupport) return isBig ? 0.92 : 1;
      const urgency = 1 + (1 - lowestAllyHp()) * 1.2;
      return (isHeal ? 1.25 : 1.05) * urgency;
    }
    case 'hold': {
      if (!isBig) return 1;
      // 危急时仍会放出治疗大招，其余情况把冷却技能留到关键时刻
      if (isHeal && lowestAllyHp() < 0.4) return 1.8;
      return 0.5;
    }
    case 'focus':
      return isBig ? 1.08 : 1;
    case 'default':
    default:
      return isBig ? 1.06 : 1;
  }
}

/** 各策略的集火权重：focus 强集火治疗/辅助，default 等小幅优先，hold 最低 */
function focusWeightOf(strategy: AutoStrategy): number {
  // 仅「优先集火」策略启用集火加权，其余策略保持原有评分行为（避免数值基线漂移）
  return strategy === 'focus' ? 0.4 : 0;
}

/** 自动战斗 AI：为指定单位选择技能与目标 */
export function chooseAutoAction(
  view: AutoView,
  actorId: string,
  rng: Rng,
  strategy: AutoStrategy = 'default'
): AutoAction {
  const actor = view.getUnit(actorId);
  if (!actor) return { skillIndex: 0, targetIds: [] };
  const enemies = view.aliveUnits(actor.side === 'ally' ? 'enemy' : 'ally');
  const allies = view.aliveUnits(actor.side);
  // 集火权重只作用于玩家一方（我方自动托管）；敌方保持原有评分，避免难度整体漂移
  const fw = actor.side === 'ally' ? focusWeightOf(strategy) : 0;
  let best: AutoAction | null = null;
  let bestScore = -Infinity;

  for (let i = 0; i < actor.skills.length; i++) {
    if ((actor.cooldowns[i] ?? 0) > 0) continue;
    const skill = actor.skills[i];
    const mult = strategyMultiplier(skill, actor, view, strategy);
    if (skill.side === 'self') {
      const primary = [actor];
      const sc = scoreSkill(actor, skill, primary, view, fw) * mult * (0.97 + rng() * 0.06);
      if (sc > bestScore) {
        bestScore = sc;
        best = { skillIndex: i, targetIds: [actor.id] };
      }
    } else if (skill.aoe) {
      const primary = skill.side === 'enemy' ? enemies : allies;
      const sc = scoreSkill(actor, skill, primary, view, fw) * mult * (0.97 + rng() * 0.06);
      if (sc > bestScore) {
        bestScore = sc;
        best = { skillIndex: i, targetIds: primary.map((t) => t.id) };
      }
    } else {
      const candidates = skill.side === 'enemy' ? enemies : allies;
      for (const target of candidates) {
        const sc = scoreSkill(actor, skill, [target], view, fw) * mult * (0.97 + rng() * 0.06);
        if (sc > bestScore) {
          bestScore = sc;
          best = { skillIndex: i, targetIds: [target.id] };
        }
      }
    }
  }

  if (!best || bestScore <= 0) {
    // 兜底：普攻
    const target = enemies[0] ?? allies[0];
    return { skillIndex: 0, targetIds: target ? [target.id] : [] };
  }
  return best;
}
