// 星契契约 × 觉醒 运行时（2026-12-28 拍板实装）
// 生效链路：buildAllyUnits 先按技能等级 scaleSkill，再套本模块的契约 / 觉醒修饰层（敌方恒为原始模板）。
// 所有修饰只放大既有字段或追加次级效果：不改冷却、不改段数、不改既有回合数。
import type { Monster, SkillDef, Species } from './types';
import { CONTRACT_MIN_STAR, LEVEL_CAP } from './constants';
import { scaleSkill, describeEffects } from './skills';
import {
  AWAKENS,
  CONTRACT_MAP,
  CONTRACTS,
  CONTRACT_TAG_LABEL,
  type ContractBranchDef,
  type ContractMod,
  type ContractTag,
} from '../data/contracts';

export { AWAKENS, CONTRACTS, CONTRACT_MAP, CONTRACT_TAG_LABEL };
export type { ContractBranchDef, ContractMod, ContractTag };

/** 契约石名称（UI 文案统一） */
export const STONE_NAME = '契约石';

export interface ContractCost {
  gold: number;
  stones: number;
}

/** 首次签订费用（按物种初始星级）：2★ 1500+1 / 3★ 3000+1 / 4★ 6000+2 / 5★ 12000+3 */
const SIGN_COST: Record<number, ContractCost> = {
  2: { gold: 1500, stones: 1 },
  3: { gold: 3000, stones: 1 },
  4: { gold: 6000, stones: 2 },
  5: { gold: 12000, stones: 3 },
};

/** 签订 / 切换费用：同一灵兽已有契约时切换分支按 50% 收费（鼓励尝试） */
export function contractSignCost(baseStar: number, switching: boolean): ContractCost {
  const c = SIGN_COST[baseStar] ?? SIGN_COST[4];
  return switching ? { gold: Math.ceil(c.gold / 2), stones: Math.ceil(c.stones / 2) } : { ...c };
}

/** 重置契约退还 30% 金币（契约石不退） */
export function contractResetRefund(baseStar: number): number {
  return Math.floor((SIGN_COST[baseStar] ?? SIGN_COST[4]).gold * 0.3);
}

/** 觉醒费用：金币 + 符文粉尘 + 契约石；觉醒不可逆（不退材料） */
export const AWAKEN_COST = { gold: 30000, runeDust: 60, stones: 6 } as const;
export const AWAKEN_REQ = { star: 6, level: LEVEL_CAP[6] } as const;

export interface ContractReq {
  key: 'star' | 'level' | 'contract';
  ok: boolean;
  text: string;
}

/** 觉醒条件（6★ + 满级 Lv.30 + 已签契约）；返回逐项是否满足 */
export function awakenRequirements(monster: Pick<Monster, 'star' | 'level' | 'contract'>): ContractReq[] {
  return [
    { key: 'star', ok: monster.star >= AWAKEN_REQ.star, text: `星级达到 ${AWAKEN_REQ.star}★` },
    { key: 'level', ok: monster.level >= AWAKEN_REQ.level, text: `等级达到 Lv.${AWAKEN_REQ.level}` },
    { key: 'contract', ok: !!monster.contract, text: '已签订星契契约' },
  ];
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const r4 = (v: number) => Math.round(v * 10000) / 10000;

function applyMod(skill: SkillDef, mod: ContractMod): SkillDef {
  if (mod.k === 'stat' || skill.id !== mod.s) return skill;
  let effects = skill.effects;
  if (mod.k === 'scale') {
    const f = 1 + mod.pct / 100;
    effects = effects.map((e) => {
      if (mod.f === 'mult' && e.type === 'damage') return { ...e, mult: r2(e.mult * f) };
      if (mod.f === 'heal' && e.type === 'heal') {
        return {
          ...e,
          ...(e.atkPct !== undefined ? { atkPct: r4(e.atkPct * f) } : {}),
          ...(e.hpPct !== undefined ? { hpPct: r4(e.hpPct * f) } : {}),
          ...(e.flat !== undefined ? { flat: Math.round(e.flat * f) } : {}),
        };
      }
      if (mod.f === 'shield' && e.type === 'shield') {
        return {
          ...e,
          ...(e.atkPct !== undefined ? { atkPct: r4(e.atkPct * f) } : {}),
          ...(e.hpPct !== undefined ? { hpPct: r4(e.hpPct * f) } : {}),
        };
      }
      if (mod.f === 'chance' && e.type === 'status') return { ...e, chance: Math.min(1, r4(e.chance + mod.pct / 100)) };
      return e;
    });
  } else if (mod.k === 'flag') {
    effects = effects.map((e) => {
      if (e.type !== 'damage') return e;
      if (mod.f === 'ignoreDef') return { ...e, ignoreDef: Math.min(100, (e.ignoreDef ?? 0) + mod.v) };
      if (mod.f === 'lifesteal') return { ...e, lifesteal: Math.min(0.5, (e.lifesteal ?? 0) + mod.v) };
      if (mod.f === 'bonusMissingHp') return { ...e, bonusMissingHp: (e.bonusMissingHp ?? 0) + mod.v };
      return { ...e, reduceAtb: Math.min(0.5, (e.reduceAtb ?? 0) + mod.v) };
    });
  } else {
    effects = [...effects, mod.e];
  }
  return { ...skill, effects, desc: describeEffects(skill, effects) };
}

function applyMods(skills: SkillDef[], mods: ContractMod[]): SkillDef[] {
  let out = skills;
  for (const mod of mods) {
    if (mod.k === 'stat') continue;
    const id = mod.s;
    out = out.map((sk) => (sk.id === id ? applyMod(sk, mod) : sk));
  }
  return out;
}

type ContractState = Pick<Monster, 'speciesId' | 'contract' | 'awakened'>;

/** 该灵兽当前生效的契约分支（未签订 / 物种不匹配返回 undefined） */
export function activeBranch(monster: ContractState): ContractBranchDef | undefined {
  const br = monster.contract ? CONTRACT_MAP[monster.contract] : undefined;
  return br && br.speciesId === monster.speciesId ? br : undefined;
}

/** 该灵兽当前生效的契约修饰（tier1；已觉醒再叠加 tier2） */
export function activeMods(monster: ContractState): ContractMod[] {
  const br = activeBranch(monster);
  if (!br) return [];
  return monster.awakened ? [...br.tier1, ...br.tier2] : br.tier1;
}

/** 契约 + 觉醒技能修饰层：未契约且未觉醒时原样返回（同一引用） */
export function applyContractAndAwaken(skills: SkillDef[], monster: ContractState): SkillDef[] {
  let out = skills;
  if (monster.awakened) out = applyMods(out, AWAKENS[monster.speciesId]?.mods ?? []);
  const mods = activeMods(monster);
  if (mods.length > 0) out = applyMods(out, mods);
  return out;
}

/** 单位级契约加成：反击概率（防御系「反击」分支） */
export function contractCounterBonus(monster: ContractState): number {
  return activeMods(monster).reduce((sum, m) => (m.k === 'stat' && m.f === 'counterChance' ? sum + m.v : sum), 0);
}

/** 详情页技能描述：按技能等级 + 当前契约 / 觉醒重新生成 */
export function contractSkillDesc(
  monster: ContractState,
  skill: SkillDef,
  level: number
): string {
  const scaled = scaleSkill(skill, level);
  return applyContractAndAwaken([scaled], monster)[0]?.desc ?? scaled.desc;
}

const FIELD_LABEL: Record<string, string> = {
  mult: '伤害倍率',
  heal: '治疗系数',
  shield: '护盾系数',
  chance: '异常命中率',
};
const FLAG_LABEL: Record<string, string> = {
  ignoreDef: '无视防御',
  lifesteal: '吸血',
  bonusMissingHp: '斩杀增伤',
  reduceAtb: '击退行动条',
};

/** 单条修饰的可读描述（用于契约面板，不落存档，改数值无需迁移） */
export function describeMod(mod: ContractMod, skills: SkillDef[]): string {
  if (mod.k === 'stat') return `反击概率 +${Math.round(mod.v * 100)}%`;
  const sk = skills.find((s) => s.id === mod.s);
  const name = sk ? `「${sk.name}」` : '';
  if (mod.k === 'scale') return `${name}${FIELD_LABEL[mod.f]} +${mod.pct}%`;
  if (mod.k === 'flag') {
    const v = mod.f === 'ignoreDef' ? `${mod.v}%` : `${Math.round(mod.v * 100)}%`;
    return `${name}${FLAG_LABEL[mod.f]} +${v}`;
  }
  return `${name}追加：${sk ? describeEffects(sk, [mod.e]) : ''}`;
}

export function describeMods(mods: ContractMod[], skills: SkillDef[]): string {
  return mods.map((m) => describeMod(m, skills)).join('；');
}

/** 契约分支说明（tier1 本体 + tier2 觉醒形态） */
export function branchText(branch: ContractBranchDef, species: Species): { tier1: string; tier2: string } {
  return {
    tier1: describeMods(branch.tier1, species.skills),
    tier2: describeMods(branch.tier2, species.skills),
  };
}

/** 觉醒质变说明 */
export function awakenText(species: Species): string {
  const def = AWAKENS[species.id];
  return def ? describeMods(def.mods, species.skills) : '';
}

/** 某只灵兽可签订分支的列表（固定 3 个） */
export function branchesOf(speciesId: string): ContractBranchDef[] {
  return CONTRACTS.filter((b) => b.speciesId === speciesId);
}

/** 契约是否已满足星级门槛 */
export function canSignStar(star: number): boolean {
  return star >= CONTRACT_MIN_STAR;
}
