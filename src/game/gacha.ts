import type { GachaResult, Monster } from './types';
import { GACHA_PITY, GACHA_RATES } from './constants';
import { SUMMON_POOL } from '../data/species';
import { pickOne, uid, type Rng } from './rng';

export interface GachaOutput {
  results: GachaResult[];
  monsters: Monster[];
  pityAfter: number;
  newSpecies: string[];
}

export interface GachaOptions {
  /**
   * 首十连新手保底：本次十连必出至少 1 只 5★。
   * 独立于 60 抽保底——不计入也不重置 summonPity（由调用方在 stats.tenPulls === 0 时传入）。
   */
  firstTenPull?: boolean;
}

function rollRarity(rng: Rng): number {
  let r = rng();
  for (const { rarity, rate } of GACHA_RATES) {
    r -= rate;
    if (r <= 0) return rarity;
  }
  return 2;
}

/**
 * 召唤核心逻辑（纯函数）
 * - 5★ 基础概率 5%，60 抽保底 5★
 * - 十连必得至少 1 只 4★ 以上
 * - 首十连新手保底（options.firstTenPull）：必出至少 1 只 5★，不影响 summonPity
 */
export function performGacha(
  count: 1 | 10,
  pityBefore: number,
  ownedSpecies: Iterable<string>,
  rng: Rng,
  now = Date.now(),
  idFactory: (prefix: string) => string = uid,
  options: GachaOptions = {}
): GachaOutput {
  const results: GachaResult[] = [];
  const monsters: Monster[] = [];
  let pity = pityBefore;

  const makeMonster = (speciesId: string, rarity: number, idx: number): Monster => ({
    id: idFactory('m'),
    speciesId,
    star: rarity,
    level: 1,
    exp: 0,
    runes: {},
    locked: false,
    createdAt: now + idx,
  });

  for (let i = 0; i < count; i++) {
    pity += 1;
    let rarity: number;
    if (pity >= GACHA_PITY) {
      rarity = 5;
    } else {
      rarity = rollRarity(rng);
    }
    if (rarity === 5) pity = 0;
    const speciesId = pickOne(rng, SUMMON_POOL[rarity]);
    const monster = makeMonster(speciesId, rarity, i);
    results.push({ speciesId, rarity, monsterId: monster.id, isNew: false });
    monsters.push(monster);
  }

  // 十连保底：至少一只 4★ 及以上（替换最后一只，不影响 5★ 保底计数）
  if (count === 10 && !results.some((r) => r.rarity >= 4)) {
    const idx = results.length - 1;
    const speciesId = pickOne(rng, SUMMON_POOL[4]);
    const monster = makeMonster(speciesId, 4, idx);
    results[idx] = { speciesId, rarity: 4, monsterId: monster.id, isNew: false };
    monsters[idx] = monster;
  }

  // 首十连新手保底：若本次十连没有 5★，将最后一只替换为 5★。
  // 独立于 60 抽保底：不修改 pity（本次十连已按自然结果累计，不因保底清零）。
  if (count === 10 && options.firstTenPull && !results.some((r) => r.rarity === 5)) {
    const idx = results.length - 1;
    const speciesId = pickOne(rng, SUMMON_POOL[5]);
    const monster = makeMonster(speciesId, 5, idx);
    results[idx] = { speciesId, rarity: 5, monsterId: monster.id, isNew: false };
    monsters[idx] = monster;
  }

  // 计算 NEW 标记（抽卡前未拥有，且本批次中首次出现）
  const initialOwned = new Set(ownedSpecies);
  const seen = new Set<string>();
  for (const r of results) {
    r.isNew = !initialOwned.has(r.speciesId) && !seen.has(r.speciesId);
    seen.add(r.speciesId);
  }
  const newSpecies = results.filter((r) => r.isNew).map((r) => r.speciesId);

  return { results, monsters, pityAfter: pity, newSpecies };
}
