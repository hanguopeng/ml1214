// 技能升级（P1 后续）：只放大伤害倍率 / 治疗与护盾系数 / 异常概率，不动冷却与回合数。
// 技能等级存于 Monster.skillLv（技能 id -> 1~5，缺省 1，旧档无此字段自动视为 Lv.1，不升存档版本）。
import type { EffectScope, Monster, SkillDef, SkillEffect } from './types';
import { BUFF_IDS, SHIELD_MAX_HP_RATIO, STATUS_META } from './constants';

/** 技能等级上限（同时受星级限制：2★=1、3★=2、4★=3、5★=4、6★=5） */
export const SKILL_MAX_LEVEL = 5;
/** 每级强化幅度：伤害倍率 / 治疗与护盾系数 / 异常概率每级 +8%（Lv.1 为基准，Lv.5 = +32%） */
export const SKILL_LEVEL_GAIN = 0.08;

/** 当前星级允许的技能等级上限：升星解锁更高技能等级 */
export function maxSkillLevelForStar(star: number): number {
  return Math.max(1, Math.min(SKILL_MAX_LEVEL, Math.floor(star) - 1));
}

/** 读取灵兽某个技能的等级（缺省 / 非法值按 1 处理） */
export function skillLevelOf(monster: Pick<Monster, 'skillLv'>, skillId: string): number {
  const v = monster.skillLv?.[skillId];
  if (typeof v !== 'number' || !Number.isFinite(v)) return 1;
  return Math.max(1, Math.min(SKILL_MAX_LEVEL, Math.floor(v)));
}

/** 升到下一级的金币消耗：1500 × 当前等级 × 星级；已达当前星级上限返回 null */
export function skillUpgradeCost(star: number, currentLevel: number): number | null {
  if (currentLevel >= maxSkillLevelForStar(star)) return null;
  return 1500 * currentLevel * Math.max(2, Math.floor(star));
}

export function skillLevelFactor(level: number): number {
  return 1 + SKILL_LEVEL_GAIN * (Math.max(1, Math.floor(level)) - 1);
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const r4 = (v: number) => Math.round(v * 10000) / 10000;

/** 按技能等级放大效果：只放大伤害倍率 / 治疗与护盾系数 / 异常概率；冷却、回合数、拉条、驱散等不变 */
export function scaleSkillEffects(effects: SkillEffect[], level: number): SkillEffect[] {
  const f = skillLevelFactor(level);
  if (f === 1) return effects;
  return effects.map((eff) => {
    switch (eff.type) {
      case 'damage':
        return { ...eff, mult: r2(eff.mult * f) };
      case 'heal':
        return {
          ...eff,
          ...(eff.atkPct !== undefined ? { atkPct: r4(eff.atkPct * f) } : {}),
          ...(eff.hpPct !== undefined ? { hpPct: r4(eff.hpPct * f) } : {}),
          ...(eff.flat !== undefined ? { flat: Math.round(eff.flat * f) } : {}),
        };
      case 'shield':
        return {
          ...eff,
          ...(eff.atkPct !== undefined ? { atkPct: r4(eff.atkPct * f) } : {}),
          ...(eff.hpPct !== undefined ? { hpPct: r4(eff.hpPct * f) } : {}),
        };
      case 'status':
        return { ...eff, chance: Math.min(1, r4(eff.chance * f)) };
      default:
        return eff;
    }
  });
}

const pctText = (ratio: number) => String(Number((ratio * 100).toFixed(1)));

function scopeLabel(scope: EffectScope, skill: SkillDef): string {
  switch (scope) {
    case 'targets':
      return skill.side === 'ally' ? '目标友方' : '目标';
    case 'allEnemies':
      return '敌方全体';
    case 'allAllies':
      return '我方全体';
    case 'otherAllies':
      return '其他友方';
    case 'self':
      return '自身';
    case 'randomEnemy':
      return '随机敌人';
    case 'lowestAlly':
      return '生命最低的友方';
  }
}

/** 由效果模板生成描述（升级后数值变化时描述必须同步，避免文案与实际效果不一致） */
export function describeEffects(skill: SkillDef, effects: SkillEffect[]): string {
  const parts: string[] = [];
  const capPct = Math.round(SHIELD_MAX_HP_RATIO * 100);
  for (const eff of effects) {
    const who = scopeLabel(eff.scope, skill);
    if (eff.type === 'damage') {
      let s = `对${who}造成${pctText(eff.mult)}%攻击伤害`;
      if ((eff.hits ?? 1) > 1) s += `（${eff.hits}段）`;
      if (eff.ignoreDef) s += `，无视${eff.ignoreDef}%防御`;
      if (eff.bonusMissingHp) s += `，目标每损失1%生命伤害提高${eff.bonusMissingHp}%`;
      if (eff.targetMaxHpPct) s += `，附加${pctText(eff.targetMaxHpPct)}%目标最大生命伤害`;
      if (eff.lifesteal) s += `，吸取${pctText(eff.lifesteal)}%伤害治疗自身`;
      if (eff.reduceAtb) s += `，击退${pctText(eff.reduceAtb)}%行动条`;
      parts.push(s);
    } else if (eff.type === 'heal') {
      const amt = [
        eff.hpPct ? `自身${pctText(eff.hpPct)}%生命` : '',
        eff.atkPct ? `${pctText(eff.atkPct)}%攻击` : '',
        eff.flat ? `${eff.flat}点` : '',
      ]
        .filter(Boolean)
        .join('+');
      parts.push(`为${who}恢复${amt}的生命`);
    } else if (eff.type === 'shield') {
      const amt = [eff.hpPct ? `自身${pctText(eff.hpPct)}%生命` : '', eff.atkPct ? `${pctText(eff.atkPct)}%攻击` : '']
        .filter(Boolean)
        .join('+');
      parts.push(`为${who}施加等同于${amt}的护盾（${eff.turns}回合，上限为目标生命${capPct}%）`);
    } else if (eff.type === 'status') {
      const meta = STATUS_META[eff.status];
      if (BUFF_IDS.includes(eff.status)) parts.push(`${who}获得${meta.name}${eff.turns}回合`);
      else parts.push(`${eff.chance < 1 ? `${pctText(eff.chance)}%概率` : ''}为${who}附加${meta.name}${eff.turns}回合`);
    } else if (eff.type === 'strip') {
      parts.push(`驱散${who}的${eff.count}个增益`);
    } else if (eff.type === 'cleanse') {
      parts.push(`净化${who}的${eff.count === undefined ? '全部' : `${eff.count}个`}减益`);
    } else if (eff.type === 'atb') {
      const chance = eff.chance !== undefined && eff.chance < 1 ? `（${pctText(eff.chance)}%概率）` : '';
      parts.push(`使${who}行动条${eff.delta > 0 ? '前进' : '后退'}${pctText(Math.abs(eff.delta))}%${chance}`);
    }
  }
  return `${parts.join('；')}。`;
}

/** 指定等级下的技能描述：Lv.1 用原始文案，Lv.2 起用模板按实际数值重新生成 */
export function skillDescAt(skill: SkillDef, level: number): string {
  if (level <= 1) return skill.desc;
  return describeEffects(skill, scaleSkillEffects(skill.effects, level));
}

/** 生成指定等级的技能定义（Lv.1 原样返回；升级后效果与描述同步放大） */
export function scaleSkill(skill: SkillDef, level: number): SkillDef {
  if (level <= 1) return skill;
  const effects = scaleSkillEffects(skill.effects, level);
  return { ...skill, effects, desc: describeEffects(skill, effects) };
}
