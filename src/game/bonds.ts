/**
 * 星契羁绊（图鉴收集加成）——2026-12-28 体验与系统优化。
 *
 * 设计约束（负责人要求）：控制加成数值，避免满图鉴老玩家与新玩家差距过大。
 * 因此本批只作用于**非战斗收益**（金币 / 灵兽经验 / 符文粉尘），不改任何战斗属性，
 * 不进入 `balance` / `acceptance` 战斗闸门；封顶很小：金币与灵兽经验最高 +6%，粉尘最高 +2%。
 *
 * 档位：每收集 5 种灵兽 +1% 金币与灵兽经验（5/10/15/20/25 → +1%~+5%）；集齐全部（29 种）再 +1%（满图鉴 +6%）；
 * 符文粉尘：每 10 种 +1%（10 → +1%、20 → +2%，封顶 +2%）。
 */
export interface CollectionBonus {
  goldPct: number;
  unitExpPct: number;
  dustPct: number;
}

/** 全图鉴物种数（与 SPECIES_LIST.length 一致；单独常量避免把 29 只灵兽数据打进首屏引用链） */
export const BOND_FULL_CODEX = 29;
export const BOND_GOLD_CAP = 5;
export const BOND_DUST_CAP = 2;

export function collectionBonus(discoveredCount: number, total = BOND_FULL_CODEX): CollectionBonus {
  const n = Math.max(0, Math.floor(Number.isFinite(discoveredCount) ? discoveredCount : 0));
  const goldPct = Math.min(BOND_GOLD_CAP, Math.floor(n / 5)) + (n >= total ? 1 : 0);
  const dustPct = Math.min(BOND_DUST_CAP, Math.floor(n / 10));
  return { goldPct, unitExpPct: goldPct, dustPct };
}

/** 按百分比加成取整（amount 为 0 或 pct 为 0 时原样返回，保证未触发加成的结算数值不变） */
export function withBonus(amount: number, pct: number): number {
  if (!amount || !pct) return amount;
  return Math.round(amount * (1 + pct / 100));
}

/** 下一档羁绊：返回还差几种、达到多少种时解锁、解锁后的金币/经验与粉尘加成（已满档返回 null） */
export function nextBondTier(
  discoveredCount: number,
  total = BOND_FULL_CODEX
): { remain: number; at: number; goldPct: number; dustPct: number } | null {
  const n = Math.max(0, Math.floor(discoveredCount));
  const cur = collectionBonus(n, total);
  const candidates = [5, 10, 15, 20, 25, total].filter((x) => x > n).sort((a, b) => a - b);
  for (const at of candidates) {
    const next = collectionBonus(at, total);
    if (next.goldPct > cur.goldPct || next.dustPct > cur.dustPct) {
      return { remain: at - n, at, goldPct: next.goldPct, dustPct: next.dustPct };
    }
  }
  return null;
}
