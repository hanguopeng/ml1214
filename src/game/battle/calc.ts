import type { Element } from '../types';
import { BUFF_VALUES, ELEMENTS } from '../constants';
import type { Advantage, BattleUnit } from './types';
import { clamp } from '../rng';

export function getAtk(u: BattleUnit): number {
  const up = u.statuses.ATK_UP ? BUFF_VALUES.ATK_UP : 0;
  const down = u.statuses.ATK_DOWN ? BUFF_VALUES.ATK_DOWN : 0;
  return Math.max(1, u.atk * (1 + up - down));
}

export function getDef(u: BattleUnit): number {
  const up = u.statuses.DEF_UP ? BUFF_VALUES.DEF_UP : 0;
  const down = u.statuses.DEF_DOWN ? BUFF_VALUES.DEF_DOWN : 0;
  return Math.max(0, u.def * (1 + up) * (1 - down));
}

export function getSpd(u: BattleUnit): number {
  const up = u.statuses.SPD_UP ? BUFF_VALUES.SPD_UP : 0;
  const down = u.statuses.SPD_DOWN ? BUFF_VALUES.SPD_DOWN : 0;
  return Math.max(1, u.spd * (1 + up - down));
}

export function getCrit(u: BattleUnit): number {
  const bonus = u.statuses.CRIT_UP ? BUFF_VALUES.CRIT_UP : 0;
  return clamp(u.critRate + bonus, 0, 100);
}

export function getAdvantage(attacker: Element, defender: Element): Advantage {
  if (ELEMENTS[attacker].strongAgainst === defender) return 'up';
  if (ELEMENTS[defender].strongAgainst === attacker) return 'down';
  return 'none';
}

export function isControlled(u: BattleUnit): boolean {
  return !!(u.statuses.STUN || u.statuses.FREEZE);
}

/** 估算一次伤害（不计暴击与浮动），用于 AI 决策 */
export function estimateDamage(
  actor: BattleUnit,
  target: BattleUnit,
  mult: number,
  ignoreDef = 0,
  bonusMissingHp = 0,
  targetMaxHpPct = 0
): number {
  const atk = getAtk(actor);
  let m = mult;
  if (bonusMissingHp > 0) m *= 1 + bonusMissingHp * (1 - target.hp / target.maxHp);
  let raw = atk * m;
  const adv = getAdvantage(actor.element, target.element);
  if (adv === 'up') raw *= 1.25;
  else if (adv === 'down') raw *= 0.8;
  const def = Math.max(0, getDef(target) * (1 - ignoreDef / 100));
  const reduction = Math.min(0.8, def / (def + 500));
  let dmg = raw * (1 - reduction);
  if (targetMaxHpPct > 0) dmg += target.maxHp * targetMaxHpPct;
  return Math.max(1, dmg);
}

/** 技能基础描述里的数值格式化（用于日志） */
export function formatEventNumber(n: number): string {
  return n >= 10000 ? `${(n / 10000).toFixed(1)}万` : String(Math.round(n));
}
