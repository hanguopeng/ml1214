// 星契契约 × 觉醒 数据（2026-12-28 拍板实装）
// 设计要点：
//  1. 每只灵兽固定 3 个契约分支（按定位模板生成），只存分支 id 到存档，效果由本文件推导；
//  2. tier 1 = 契约本体（4★ 起可签订），tier 2 = 觉醒形态（觉醒后同一分支生效）；
//  3. 觉醒另有「3 技能质变」+ 全属性 +8%（见 AWAKENS 与 constants.AWAKEN_STAT_PCT）；
//  4. 所有修饰只放大既有字段 / 追加次级效果，不改冷却、不改段数、不改既有回合数（与技能升级同一红线）。
import type { EffectScope, Role, SkillDef, SkillEffect, Species, StatusId } from '../game/types';
import { AWAKEN_STAT_PCT } from '../game/constants';
import { SPECIES_LIST } from './species';

export type ContractTag =
  | 'burn'
  | 'burst'
  | 'sustain'
  | 'shield'
  | 'counter'
  | 'control'
  | 'heal'
  | 'haste'
  | 'cleanse'
  | 'pierce'
  | 'break'
  | 'suppress';

export type ContractField = 'mult' | 'heal' | 'shield' | 'chance';
export type ContractFlag = 'ignoreDef' | 'lifesteal' | 'bonusMissingHp' | 'reduceAtb';

/** 契约修饰：scale 放大既有字段 / flag 追加伤害标记 / add 追加次级效果 / stat 单位级属性（反击概率） */
export type ContractMod =
  | { k: 'scale'; s: string; f: ContractField; pct: number }
  | { k: 'add'; s: string; e: SkillEffect }
  | { k: 'flag'; s: string; f: ContractFlag; v: number }
  | { k: 'stat'; f: 'counterChance'; v: number };

export interface ContractBranchDef {
  id: string;
  speciesId: string;
  name: string;
  tag: ContractTag;
  /** 契约本体（未觉醒即生效） */
  tier1: ContractMod[];
  /** 觉醒形态（已觉醒 + 已签该分支时与 tier1 叠加生效） */
  tier2: ContractMod[];
}

export interface AwakenDef {
  speciesId: string;
  /** 觉醒全属性加成（生命 / 攻击 / 防御） */
  statPct: number;
  /** 觉醒质变：3 技能追加一条次级效果（未签契约也生效） */
  mods: ContractMod[];
}

export const CONTRACT_TAG_LABEL: Record<ContractTag, string> = {
  burn: '持续伤害',
  burst: '爆发',
  sustain: '吸血续航',
  shield: '护盾',
  counter: '反击',
  control: '控制',
  heal: '治疗',
  haste: '拉条',
  cleanse: '净化',
  pierce: '穿透',
  break: '破甲',
  suppress: '压制',
};

const ROLE_TAGS: Record<Role, [ContractTag, ContractTag, ContractTag]> = {
  attack: ['burn', 'burst', 'sustain'],
  defense: ['shield', 'counter', 'control'],
  support: ['heal', 'haste', 'cleanse'],
  speed: ['pierce', 'break', 'suppress'],
};

/** 每只灵兽 3 个分支名（按「方向 A B C」顺序；与 ROLE_TAGS 一一对应） */
const BRANCH_NAMES: Record<string, string> = {
  jiuwei: '灼心 烈爪 饮焰',
  longji: '玄甲 龙威 镇海',
  qingluan: '甘霖 风语 清音',
  moyao: '噬影 裂渊 饮血',
  yaoguang: '圣盾 麟威 曜镇',
  canying: '影刃 裂甲 缚影',
  kunpeng: '溟灼 怒涛 吞海',
  chiyan: '灼心 烈爪 饮焰',
  shuangjing: '霜刃 凝霜 冰缚',
  jifeng: '风刃 裂甲 缠风',
  huiguang: '圣泉 光涌 净光',
  yingren: '毒灼 暗刺 血饮',
  xuanjia: '鲸盾 潮反 镇浪',
  linghua: '花露 花潮 清芬',
  yanjia: '熔甲 炽反 炎镇',
  tianma: '圣灼 辉斩 光饮',
  rongyan: '岩甲 熔反 地镇',
  lushui: '甘霖 涌泉 清流',
  fengling: '铃愈 铃涌 清铃',
  guangtuan: '糯盾 弹反 光镇',
  anye: '暗刃 蚀甲 夜缚',
  qingya: '翎灼 隼刺 羽饮',
  shuita: '浪灼 尾刺 水饮',
  huomiao: '火灼 猛撞 贪食',
  shuidi: '水珠 涟漪 清泉',
  fengrong: '绒刺 缠甲 风缚',
  guangying: '萤光 微涌 萤净',
  anmeiqiu: '煤灼 黑刺 暗吸',
  paopao: '泡盾 钳反 蟹镇',
};

const scopeOf = (sk: SkillDef): EffectScope =>
  sk.side === 'ally' ? 'allAllies' : sk.side === 'self' ? 'self' : sk.aoe ? 'allEnemies' : 'targets';

function buildPairs(sp: Species): [ContractMod[], ContractMod[]][] {
  const s1 = sp.skills[0];
  const s2 = sp.skills[1] ?? s1;
  const ult = sp.skills[sp.skills.length - 1];
  const hasDmg = (sk: SkillDef) => sk.effects.some((e) => e.type === 'damage');
  const lastDmg = [...sp.skills].reverse().find(hasDmg) ?? s1;
  const shieldSk = sp.skills.find((sk) => sk.effects.some((e) => e.type === 'shield')) ?? s2;
  const healSk = sp.skills.find((sk) => sk.effects.some((e) => e.type === 'heal')) ?? s2;
  const debuffSk = sp.skills.find(
    (sk) => sk.side === 'enemy' && sk.effects.some((e) => e.type === 'status' && e.chance < 1)
  );

  const addStatus = (sk: SkillDef, status: StatusId, turns: number, chance: number): ContractMod => ({
    k: 'add',
    s: sk.id,
    e: { type: 'status', scope: scopeOf(sk), status, turns, chance },
  });
  const addAtb = (sk: SkillDef, delta: number): ContractMod => ({
    k: 'add',
    s: sk.id,
    e: { type: 'atb', scope: scopeOf(sk), delta },
  });
  const addHeal = (sk: SkillDef, atkPct: number): ContractMod => ({
    k: 'add',
    s: sk.id,
    e: { type: 'heal', scope: scopeOf(sk), atkPct },
  });
  const addShield = (sk: SkillDef, hpPct: number, atkPct: number): ContractMod => ({
    k: 'add',
    s: sk.id,
    e: { type: 'shield', scope: scopeOf(sk), hpPct, atkPct, turns: 2 },
  });
  const addCleanse = (sk: SkillDef, count: number): ContractMod => ({
    k: 'add',
    s: sk.id,
    e: { type: 'cleanse', scope: scopeOf(sk), count },
  });
  const scale = (sk: SkillDef, f: ContractField, pct: number): ContractMod => ({ k: 'scale', s: sk.id, f, pct });
  const flag = (sk: SkillDef, f: ContractFlag, v: number): ContractMod => ({ k: 'flag', s: sk.id, f, v });
  const stat = (v: number): ContractMod => ({ k: 'stat', f: 'counterChance', v });
  /** 控制类分支 tier1：有减益技能则提升异常命中率，否则给 1 技能追加减速 */
  const controlT1 = (): ContractMod => (debuffSk ? scale(debuffSk, 'chance', 10) : addStatus(s1, 'SPD_DOWN', 2, 0.4));

  if (sp.role === 'attack') {
    return [
      [[addStatus(s1, 'BURN', 2, 0.35)], [addStatus(ult, 'BURN', 2, 0.4)]],
      [[scale(ult, 'mult', 10)], [flag(ult, 'ignoreDef', 12)]],
      [[flag(s1, 'lifesteal', 0.1)], [flag(s1, 'lifesteal', 0.05), scale(ult, 'mult', 10)]],
    ];
  }
  if (sp.role === 'defense') {
    return [
      [[scale(shieldSk, 'shield', 12)], [addHeal(shieldSk, 0.25)]],
      [[stat(0.12)], [stat(0.1)]],
      [[controlT1()], [addStatus(s1, 'DEF_DOWN', 2, 0.45)]],
    ];
  }
  if (sp.role === 'support') {
    return [
      [[scale(healSk, 'heal', 12)], [addShield(healSk, 0.04, 0.25)]],
      [[addAtb(s2, 0.08)], [addAtb(ult, 0.07)]],
      [[addCleanse(s2, 1)], [addHeal(s2, 0.25)]],
    ];
  }
  return [
    [[flag(s1, 'ignoreDef', 10)], [scale(lastDmg, 'mult', 10)]],
    [[addStatus(s1, 'DEF_DOWN', 2, 0.4)], [flag(lastDmg, 'reduceAtb', 0.1)]],
    [[controlT1()], [addAtb(s1, -0.1)]],
  ];
}

function buildAwaken(sp: Species): AwakenDef {
  const ult = sp.skills[sp.skills.length - 1];
  const mod: ContractMod =
    sp.role === 'attack'
      ? { k: 'add', s: ult.id, e: { type: 'status', scope: scopeOf(ult), status: 'DEF_DOWN', turns: 2, chance: 0.5 } }
      : sp.role === 'defense'
        ? { k: 'add', s: ult.id, e: { type: 'shield', scope: 'allAllies', hpPct: 0.05, atkPct: 0.2, turns: 2 } }
        : sp.role === 'support'
          ? { k: 'add', s: ult.id, e: { type: 'status', scope: 'allAllies', status: 'ATK_UP', turns: 2, chance: 1 } }
          : { k: 'add', s: ult.id, e: { type: 'atb', scope: 'allEnemies', delta: -0.1 } };
  return { speciesId: sp.id, statPct: AWAKEN_STAT_PCT, mods: [mod] };
}

/** 全部契约分支（29 只 × 3 = 87 条） */
export const CONTRACTS: ContractBranchDef[] = SPECIES_LIST.flatMap((sp) => {
  const names = (BRANCH_NAMES[sp.id] ?? '星契 星辉 星渊').split(' ');
  const tags = ROLE_TAGS[sp.role];
  return buildPairs(sp).map(([tier1, tier2], i) => ({
    id: `${sp.id}_${tags[i]}`,
    speciesId: sp.id,
    name: names[i] ?? tags[i],
    tag: tags[i],
    tier1,
    tier2,
  }));
});

export const CONTRACT_MAP: Record<string, ContractBranchDef> = Object.fromEntries(CONTRACTS.map((b) => [b.id, b]));

/** 每只灵兽的觉醒定义（29 条） */
export const AWAKENS: Record<string, AwakenDef> = Object.fromEntries(
  SPECIES_LIST.map((sp) => [sp.id, buildAwaken(sp)])
);
