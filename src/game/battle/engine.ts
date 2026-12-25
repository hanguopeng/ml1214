import type {
  AutoStrategy,
  DamageEffect,
  SkillDef,
  SkillEffect,
  StatusId,
  EffectScope,
} from '../types';
import {
  BUFF_IDS,
  BUFF_VALUES,
  DEBUFF_IDS,
  ELEMENTS,
  SHIELD_MAX_HP_RATIO,
  ELEMENT_ADVANTAGE,
  ELEMENT_DISADVANTAGE,
} from '../constants';
import { clamp, mulberry32, type Rng } from '../rng';
import { getAdvantage, getAtk, getCrit, getDef, getSpd, isControlled } from './calc';
import { chooseAutoAction } from './ai';
import type {
  AutoAction,
  BattleConfig,
  BattleEvent,
  BattleStatLine,
  BattleUnit,
  BattleUnitInput,
  TurnResult,
} from './types';

const EPS = 1e-6;

export class BattleEngine {
  units: BattleUnit[] = [];
  waveIndex = 0;
  finished = false;
  victory = false;
  turnCount = 0;
  readonly rng: Rng;
  readonly unitStats: Record<string, { damage: number; healing: number; taken: number }> = {};
  readonly totalWaves: number;

  private waveInputs: BattleUnitInput[][];
  private pendingInitial = true;
  private forcedActor: string | null = null;
  /** 敌方治疗衰减计数：本场战斗中敌方已施放的治疗次数 */
  private enemyHealCasts = 0;
  private extraChainActor: string | null = null;
  private extraChainCount = 0;

  constructor(config: BattleConfig) {
    this.rng = mulberry32(config.seed ?? (Date.now() & 0x7fffffff));
    this.waveInputs = config.waves;
    this.totalWaves = Math.max(1, config.waves.length);
    for (const input of config.allies) {
      const u = this.makeUnit(input);
      this.units.push(u);
      this.unitStats[u.id] = { damage: 0, healing: 0, taken: 0 };
    }
    this.spawnWave(0);
  }

  private makeUnit(input: BattleUnitInput): BattleUnit {
    return {
      ...input,
      skills: input.skills.map((s) => ({ ...s })),
      hp: input.maxHp,
      atb: 0,
      alive: true,
      statuses: {},
      cooldowns: input.skills.map(() => 0),
    };
  }

  private spawnWave(index: number) {
    this.waveIndex = index;
    this.units = this.units.filter((u) => u.side === 'ally');
    for (const u of this.units) {
      u.statuses = {};
      // 注意：冷却跨波次保留，不能在这里清零，否则多波次关卡的大招会变成每波白嫖
      // 行动条跨波次保留（P0-7）：慢速单位不会因每波重置而永远轮不到出手
    }
    const inputs = this.waveInputs[index] ?? [];
    const spawned: BattleUnit[] = [];
    inputs.forEach((input, i) => {
      const id = `e${index}_${i}`;
      const u = this.makeUnit({ ...input, id, slot: i, side: 'enemy' });
      this.units.push(u);
      spawned.push(u);
      this.unitStats[id] = { damage: 0, healing: 0, taken: 0 };
    });
    // P0-7：首轮行动条按速度压缩到 45%~100%，慢速单位也能在首轮获得出手机会
    // 后续波次的新敌人从 0 起步（不额外加速），我方已积累的行动条跨波次保留
    if (index === 0) this.seedInitialAtb(this.units.filter((u) => u.alive));
  }

  private seedInitialAtb(units: BattleUnit[]) {
    const alive = this.units.filter((u) => u.alive);
    const maxSpd = Math.max(1, ...alive.map((u) => getSpd(u)));
    for (const u of units) {
      u.atb = Math.min(1000, 1000 * (0.45 + 0.55 * (getSpd(u) / maxSpd)));
    }
  }

  getUnit(id: string): BattleUnit | undefined {
    return this.units.find((u) => u.id === id);
  }

  aliveUnits(side: 'ally' | 'enemy'): BattleUnit[] {
    return this.units.filter((u) => u.side === side && u.alive);
  }

  allUnits(): BattleUnit[] {
    return this.units;
  }

  private enemyUnits(): BattleUnit[] {
    return this.units.filter((u) => u.side === 'enemy');
  }

  private makeWaveStartEvent(): BattleEvent {
    const enemies = this.units
      .filter((u) => u.side === 'enemy')
      .map((u) => ({
        id: u.id,
        speciesId: u.speciesId,
        name: u.name,
        element: u.element,
        star: u.star,
        level: u.level,
        isBoss: u.isBoss,
      }));
    return {
      type: 'waveStart',
      wave: this.waveIndex,
      totalWaves: this.totalWaves,
      boss: enemies.some((e) => e.isBoss),
      enemies,
    };
  }

  private finishBattle(victory: boolean, events: BattleEvent[]) {
    this.finished = true;
    this.victory = victory;
    this.forcedActor = null;
    events.push({ type: 'battleEnd', victory, turns: this.turnCount });
  }

  /** 推进战斗直到有一名单位可以行动（或产生波次切换/战斗结束事件） */
  nextTurn(): TurnResult {
    const events: BattleEvent[] = [];
    if (this.pendingInitial) {
      this.pendingInitial = false;
      events.push(this.makeWaveStartEvent());
    }
    if (this.finished) return { actorId: null, events };

    // 敌方全灭 → 下一波或胜利
    if (this.aliveUnits('enemy').length === 0) {
      events.push({ type: 'waveClear', wave: this.waveIndex });
      if (this.waveIndex + 1 < this.waveInputs.length) {
        this.spawnWave(this.waveIndex + 1);
        events.push(this.makeWaveStartEvent());
        return { actorId: null, events };
      }
      this.finishBattle(true, events);
      return { actorId: null, events };
    }
    // 我方全灭 → 失败
    if (this.aliveUnits('ally').length === 0) {
      this.finishBattle(false, events);
      return { actorId: null, events };
    }

    let actor: BattleUnit | undefined;
    if (this.forcedActor) {
      const f = this.getUnit(this.forcedActor);
      this.forcedActor = null;
      if (f && f.alive && f.atb >= 1000 - EPS) actor = f;
      else {
        this.extraChainActor = null;
        this.extraChainCount = 0;
      }
    }
    if (!actor) {
      this.tickToNextReady();
      actor = this.pickReadyActor();
    }
    if (!actor) return { actorId: null, events };

    // 回合开始：冷却 -1
    for (let i = 0; i < actor.cooldowns.length; i++) {
      if (actor.cooldowns[i] > 0) actor.cooldowns[i] -= 1;
    }

    // 持续伤害（灼烧、中毒）在回合开始时结算，无视防御与护盾
    for (const dotId of ['BURN', 'POISON'] as const) {
      const st = actor.statuses[dotId];
      if (!st) continue;
      const amount = Math.max(1, Math.round(st.value));
      const hpBefore = actor.hp;
      actor.hp = Math.max(0, actor.hp - amount);
      const killed = actor.hp <= 0;
      if (st.sourceId && this.unitStats[st.sourceId]) {
        this.unitStats[st.sourceId].damage += Math.min(amount, hpBefore);
      }
      if (this.unitStats[actor.id]) {
        this.unitStats[actor.id].taken += Math.min(amount, hpBefore);
      }
      events.push({ type: 'dot', unitId: actor.id, status: dotId, amount, hpAfter: actor.hp, killed });
      if (killed) {
        actor.alive = false;
        actor.atb = 0;
        events.push({ type: 'death', unitId: actor.id });
        this.extraChainActor = null;
        this.extraChainCount = 0;
        return { actorId: null, events };
      }
    }

    // 眩晕 / 冰冻：跳过本次行动
    const control: 'STUN' | 'FREEZE' | null = actor.statuses.STUN
      ? 'STUN'
      : actor.statuses.FREEZE
        ? 'FREEZE'
        : null;
    if (control) {
      events.push({ type: 'turnStart', unitId: actor.id });
      events.push({ type: 'skipTurn', unitId: actor.id, reason: control });
      this.tickEndOfTurn(actor, events);
      this.extraChainActor = null;
      this.extraChainCount = 0;
      return { actorId: null, events };
    }

    events.push({ type: 'turnStart', unitId: actor.id });
    return { actorId: actor.id, events };
  }

  private tickToNextReady() {
    const alive = this.units.filter((u) => u.alive);
    if (alive.length === 0) return;
    if (alive.some((u) => u.atb >= 1000 - EPS)) return;
    let minTicks = Infinity;
    for (const u of alive) {
      const spd = getSpd(u);
      if (spd <= 0) continue;
      const t = (1000 - u.atb) / spd;
      if (t < minTicks) minTicks = t;
    }
    if (!isFinite(minTicks)) return;
    for (const u of alive) {
      u.atb += getSpd(u) * minTicks;
      if (Math.abs(u.atb - 1000) < 1e-7) u.atb = 1000;
    }
  }

  private pickReadyActor(): BattleUnit | undefined {
    const ready = this.units
      .map((u, idx) => ({ u, idx }))
      .filter((x) => x.u.alive && x.u.atb >= 1000 - EPS);
    if (ready.length === 0) return undefined;
    ready.sort((a, b) => {
      if (Math.abs(b.u.atb - a.u.atb) > 1e-6) return b.u.atb - a.u.atb;
      const ds = getSpd(b.u) - getSpd(a.u);
      if (Math.abs(ds) > 1e-6) return ds;
      return a.idx - b.idx;
    });
    return ready[0].u;
  }

  /** 预测接下来的行动顺序（用于行动条 UI） */
  predictOrder(count: number): string[] {
    const order: string[] = [];
    const sim = this.units
      .map((u, idx) => ({ id: u.id, atb: u.atb, spd: getSpd(u), alive: u.alive, idx }))
      .filter((u) => u.alive);
    if (sim.length === 0) return order;
    if (this.forcedActor) {
      const f = sim.find((s) => s.id === this.forcedActor);
      if (f) {
        order.push(f.id);
        f.atb = 0;
      }
    }
    let guard = 0;
    while (order.length < count && guard < 400) {
      guard++;
      if (sim.every((s) => s.atb < 1000 - EPS)) {
        let minTicks = Infinity;
        for (const s of sim) {
          if (s.spd <= 0) continue;
          const t = (1000 - s.atb) / s.spd;
          if (t < minTicks) minTicks = t;
        }
        if (!isFinite(minTicks)) break;
        for (const s of sim) s.atb += s.spd * minTicks;
      }
      let best: (typeof sim)[number] | null = null;
      for (const s of sim) {
        if (s.atb < 1000 - EPS) continue;
        if (
          !best ||
          s.atb > best.atb + 1e-6 ||
          (Math.abs(s.atb - best.atb) <= 1e-6 && (s.spd > best.spd + 1e-6 || (Math.abs(s.spd - best.spd) <= 1e-6 && s.idx < best.idx)))
        ) {
          best = s;
        }
      }
      if (!best) break;
      order.push(best.id);
      best.atb = 0;
    }
    return order;
  }

  /** 当前存活单位的行动条快照（0~1 进度 + 速度），用于行动条 UI 去重与进度显示 */
  atbSnapshot(): { id: string; atb: number; spd: number }[] {
    return this.units
      .filter((u) => u.alive)
      .map((u) => ({ id: u.id, atb: Math.max(0, Math.min(1, u.atb / 1000)), spd: getSpd(u) }));
  }

  autoAction(actorId: string, strategy: AutoStrategy = 'default'): AutoAction {
    return chooseAutoAction(this, actorId, this.rng, strategy);
  }

  execute(actorId: string, skillIndex: number, targetIds: string[]): BattleEvent[] {
    const events: BattleEvent[] = [];
    if (this.finished) return events;
    const actor = this.getUnit(actorId);
    if (!actor || !actor.alive) return events;
    const skill = actor.skills[skillIndex];
    if (!skill) return events;
    if ((actor.cooldowns[skillIndex] ?? 0) > 0) return events;

    const wasExtra = this.extraChainActor === actorId;
    const chainBefore = wasExtra ? this.extraChainCount : 0;
    actor.atb = 0;
    this.turnCount += 1;

    this.performSkill(actor, skillIndex, targetIds, events, false);

    if (actor.alive) this.tickEndOfTurn(actor, events);

    if (
      !this.finished &&
      actor.alive &&
      actor.violentChance > 0 &&
      this.aliveUnits(actor.side === 'ally' ? 'enemy' : 'ally').length > 0 &&
      chainBefore < 2 &&
      this.rng() < actor.violentChance
    ) {
      actor.atb = 1000;
      this.forcedActor = actor.id;
      this.extraChainActor = actor.id;
      this.extraChainCount = chainBefore + 1;
      events.push({ type: 'extraTurn', unitId: actor.id });
    } else {
      this.extraChainActor = null;
      this.extraChainCount = 0;
    }
    return events;
  }

  private resolvePrimaryTargets(actor: BattleUnit, skill: SkillDef, targetIds: string[]): BattleUnit[] {
    const enemySide = actor.side === 'ally' ? 'enemy' : 'ally';
    if (skill.side === 'self') return actor.alive ? [actor] : [];
    if (skill.aoe) {
      return this.aliveUnits(skill.side === 'enemy' ? enemySide : actor.side);
    }
    const side = skill.side === 'enemy' ? enemySide : actor.side;
    const picked: BattleUnit[] = [];
    for (const id of targetIds) {
      const u = this.getUnit(id);
      if (u && u.alive && u.side === side && !picked.includes(u)) picked.push(u);
    }
    if (picked.length > 0) return picked;
    // 兜底目标
    const pool = this.aliveUnits(side);
    if (pool.length === 0) return [];
    if (skill.side === 'ally') {
      pool.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
      return [pool[0]];
    }
    return [pool[0]];
  }

  private resolveScope(
    actor: BattleUnit,
    scope: EffectScope,
    primary: BattleUnit[]
  ): BattleUnit[] {
    const enemySide = actor.side === 'ally' ? 'enemy' : 'ally';
    switch (scope) {
      case 'targets':
        return primary.filter((t) => t.alive);
      case 'allEnemies':
        return this.aliveUnits(enemySide);
      case 'allAllies':
        return this.aliveUnits(actor.side);
      case 'otherAllies':
        return this.aliveUnits(actor.side).filter((u) => u.id !== actor.id);
      case 'self':
        return actor.alive ? [actor] : [];
      case 'randomEnemy': {
        const pool = this.aliveUnits(enemySide);
        if (pool.length === 0) return [];
        return [pool[Math.floor(this.rng() * pool.length)]];
      }
      case 'lowestAlly': {
        const pool = this.aliveUnits(actor.side);
        if (pool.length === 0) return [];
        pool.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
        return [pool[0]];
      }
    }
  }

  private performSkill(
    actor: BattleUnit,
    skillIndex: number,
    targetIds: string[],
    events: BattleEvent[],
    isCounter: boolean
  ) {
    const skill = actor.skills[skillIndex];
    if (!skill) return;
    // 冷却 N 回合 = 使用后的接下来 N 个自身回合内不可再次使用：
    // 回合开始时会先 -1，所以这里写入 N+1，保证第 N+1 个自身回合才恢复可用
    if (skill.cooldown > 0) actor.cooldowns[skillIndex] = skill.cooldown + 1;
    const primary = this.resolvePrimaryTargets(actor, skill, targetIds);
    events.push({
      type: 'skill',
      actorId: actor.id,
      skillIndex,
      skillName: skill.name,
      icon: skill.icon,
      side: skill.side,
      aoe: skill.aoe,
      targetIds: primary.map((t) => t.id),
      element: actor.element,
      counter: isCounter,
    });

    const counterCandidates = new Set<string>();

    for (const eff of skill.effects) {
      if (!actor.alive) break;
      switch (eff.type) {
        case 'damage':
          this.handleDamageEffect(actor, eff, primary, events, counterCandidates, isCounter);
          break;
        case 'heal':
          this.handleHealEffect(actor, eff, primary, events);
          break;
        case 'shield':
          this.handleShieldEffect(actor, eff, primary, events);
          break;
        case 'status':
          this.handleStatusEffect(actor, eff, primary, events);
          break;
        case 'strip':
          this.handleStripEffect(actor, eff, primary, events);
          break;
        case 'cleanse':
          this.handleCleanseEffect(actor, eff, primary, events);
          break;
        case 'atb':
          this.handleAtbEffect(actor, eff, primary, events);
          break;
      }
    }

    // 反击（符文 4 件套）：受到直接攻击后概率用普攻反击，每次行动最多触发 2 次，反击不会连锁
    if (!isCounter && counterCandidates.size > 0) {
      let triggered = 0;
      for (const id of counterCandidates) {
        if (triggered >= 2) break;
        if (!actor.alive) break;
        const target = this.getUnit(id);
        if (!target || !target.alive || target.id === actor.id) continue;
        if (target.counterChance <= 0 || isControlled(target)) continue;
        if (target.side === actor.side) continue;
        if (this.rng() < target.counterChance) {
          triggered++;
          this.performSkill(target, 0, [actor.id], events, true);
        }
      }
    }
  }

  private handleDamageEffect(
    actor: BattleUnit,
    eff: DamageEffect,
    primary: BattleUnit[],
    events: BattleEvent[],
    counterCandidates: Set<string>,
    isCounter: boolean
  ) {
    const hits = Math.max(1, eff.hits ?? 1);
    let totalHpLost = 0;
    const hitTargets: BattleUnit[] = [];

    for (let h = 0; h < hits; h++) {
      if (!actor.alive) break;
      const targets = this.resolveScope(actor, eff.scope, primary);
      for (const target of targets) {
        if (!target.alive) continue;
        const res = this.dealDamage(actor, target, eff, events);
        totalHpLost += res.hpLost;
        if (!hitTargets.includes(target)) hitTargets.push(target);
        if (!isCounter && target.side !== actor.side) counterCandidates.add(target.id);
      }
    }

    if (eff.reduceAtb) {
      for (const t of hitTargets) {
        if (t.alive) this.changeAtb(t, -eff.reduceAtb, events, true);
      }
    }

    const steal = (eff.lifesteal ?? 0) + actor.lifesteal;
    if (steal > 0 && totalHpLost > 0 && actor.alive) {
      this.applyHeal(actor, actor, Math.round(totalHpLost * steal), events);
    }
  }

  private dealDamage(
    actor: BattleUnit,
    target: BattleUnit,
    eff: DamageEffect,
    events: BattleEvent[]
  ): { hpLost: number; absorbed: number; killed: boolean } {
    const atk = getAtk(actor);
    let mult = eff.mult;
    if (eff.bonusMissingHp) mult *= 1 + eff.bonusMissingHp * (1 - target.hp / target.maxHp);
    let raw = atk * mult;
    const advantage = getAdvantage(actor.element, target.element);
    if (advantage === 'up') raw *= ELEMENT_ADVANTAGE;
    else if (advantage === 'down') raw *= ELEMENT_DISADVANTAGE;

    const crit = this.rng() < clamp(getCrit(actor) / 100, 0, 1);
    if (crit) raw *= 1 + actor.critDmg / 100;

    const def = Math.max(0, getDef(target) * (1 - (eff.ignoreDef ?? 0) / 100));
    const reduction = Math.min(0.8, def / (def + 500));
    let dmg = raw * (1 - reduction);
    if (eff.targetMaxHpPct) dmg += target.maxHp * eff.targetMaxHpPct;
    const variance = 0.95 + this.rng() * 0.1;
    dmg = Math.max(1, Math.round(dmg * variance));

    const shield = target.statuses.SHIELD;
    let absorbed = 0;
    if (shield && shield.value > 0) {
      absorbed = Math.min(shield.value, dmg);
      shield.value -= absorbed;
      if (shield.value <= 0) delete target.statuses.SHIELD;
    }
    const through = dmg - absorbed;
    const hpBefore = target.hp;
    target.hp = Math.max(0, target.hp - through);
    const hpLost = hpBefore - target.hp;
    const killed = target.hp <= 0;

    if (this.unitStats[actor.id]) {
      this.unitStats[actor.id].damage += hpLost + absorbed;
    }
    if (this.unitStats[target.id]) {
      this.unitStats[target.id].taken += hpLost + absorbed;
    }

    events.push({
      type: 'damage',
      targetId: target.id,
      sourceId: actor.id,
      amount: dmg,
      hpAfter: target.hp,
      shieldAfter: target.statuses.SHIELD?.value ?? 0,
      crit,
      advantage,
      absorbed,
      killed,
      element: actor.element,
    });
    if (absorbed > 0 && !target.statuses.SHIELD) {
      events.push({ type: 'statusExpire', targetId: target.id, status: 'SHIELD' });
    }
    if (killed) {
      target.alive = false;
      target.atb = 0;
      events.push({ type: 'death', unitId: target.id });
    }
    return { hpLost, absorbed, killed };
  }

  private applyHeal(source: BattleUnit, target: BattleUnit, amount: number, events: BattleEvent[]) {
    if (!target.alive || amount <= 0) return;
    const real = Math.min(amount, target.maxHp - target.hp);
    if (real <= 0) return;
    target.hp += real;
    if (this.unitStats[source.id]) this.unitStats[source.id].healing += real;
    events.push({ type: 'heal', targetId: target.id, sourceId: source.id, amount: real, hpAfter: target.hp });
  }

  private handleHealEffect(
    actor: BattleUnit,
    eff: Extract<SkillEffect, { type: 'heal' }>,
    primary: BattleUnit[],
    events: BattleEvent[]
  ) {
    const targets = this.resolveScope(actor, eff.scope, primary);
    const base =
      getAtk(actor) * (eff.atkPct ?? 0) + actor.maxHp * (eff.hpPct ?? 0) + (eff.flat ?? 0);
    // 敌方治疗衰减：同一场战斗中敌方每施放一次治疗，后续治疗量 ×0.8（最低 35%），
    // 避免高治疗关卡被拖成 80~100 回合的拉锯；我方治疗不受影响。
    const decay = actor.side === 'enemy' ? Math.max(0.15, Math.pow(0.55, this.enemyHealCasts)) * 0.7 : 1;
    const amount = Math.round(base * decay);
    if (actor.side === 'enemy' && amount > 0) this.enemyHealCasts += 1;
    for (const t of targets) this.applyHeal(actor, t, amount, events);
  }

  private applyShield(target: BattleUnit, amount: number, turns: number, sourceId: string, events: BattleEvent[]) {
    if (!target.alive || amount <= 0) return;
    const cap = Math.max(1, Math.round(target.maxHp * SHIELD_MAX_HP_RATIO));
    const existing = target.statuses.SHIELD;
    const current = existing?.value ?? 0;
    const actual = Math.min(amount, Math.max(0, cap - current));
    if (actual <= 0) return;
    if (existing) {
      existing.value += actual;
      existing.turns = Math.max(existing.turns, turns);
      if (target.id === sourceId) existing.fresh = true;
    } else {
      target.statuses.SHIELD = {
        id: 'SHIELD',
        turns,
        value: actual,
        fresh: target.id === sourceId,
        sourceId,
      };
    }
    events.push({ type: 'shield', targetId: target.id, amount: actual, turns });
  }

  private handleShieldEffect(
    actor: BattleUnit,
    eff: Extract<SkillEffect, { type: 'shield' }>,
    primary: BattleUnit[],
    events: BattleEvent[]
  ) {
    const targets = this.resolveScope(actor, eff.scope, primary);
    // 敌方护盾同样打折（敌方攻击带 1.8× 关卡系数，全额护盾会显著拖长战斗）
    const amount = Math.round(
      (getAtk(actor) * (eff.atkPct ?? 0) + actor.maxHp * (eff.hpPct ?? 0)) * (actor.side === 'enemy' ? 0.6 : 1)
    );
    for (const t of targets) this.applyShield(t, amount, eff.turns, actor.id, events);
  }

  private handleStatusEffect(
    actor: BattleUnit,
    eff: Extract<SkillEffect, { type: 'status' }>,
    primary: BattleUnit[],
    events: BattleEvent[]
  ) {
    const targets = this.resolveScope(actor, eff.scope, primary);
    const isBuff = BUFF_IDS.includes(eff.status);
    for (const t of targets) {
      if (!t.alive) continue;
      let applied = true;
      if (!isBuff) {
        const chance = clamp((eff.chance * (1 + actor.acc / 100)) / (1 + t.res / 100), 0, 1);
        applied = this.rng() < chance;
      }
      if (applied) {
        const existing = t.statuses[eff.status];
        const selfApplied = t.id === actor.id;
        let value = 0;
        if (eff.status === 'BURN') value = Math.round(getAtk(actor) * BUFF_VALUES.BURN_RATIO);
        else if (eff.status === 'POISON') value = Math.round(getAtk(actor) * BUFF_VALUES.POISON_RATIO);
        if (existing) {
          existing.turns = Math.max(existing.turns, eff.turns);
          existing.value = Math.max(existing.value, value);
          existing.sourceId = actor.id;
          if (selfApplied) existing.fresh = true;
        } else {
          t.statuses[eff.status] = {
            id: eff.status,
            turns: eff.turns,
            value,
            fresh: selfApplied,
            sourceId: actor.id,
          };
        }
      }
      events.push({
        type: 'status',
        targetId: t.id,
        status: eff.status,
        turns: eff.turns,
        applied,
        sourceId: actor.id,
      });
    }
  }

  private handleStripEffect(
    actor: BattleUnit,
    eff: Extract<SkillEffect, { type: 'strip' }>,
    primary: BattleUnit[],
    events: BattleEvent[]
  ) {
    const targets = this.resolveScope(actor, eff.scope, primary);
    for (const t of targets) {
      if (!t.alive) continue;
      const removed: StatusId[] = [];
      for (const id of BUFF_IDS) {
        if (removed.length >= eff.count) break;
        if (t.statuses[id]) {
          delete t.statuses[id];
          removed.push(id);
        }
      }
      if (removed.length > 0) events.push({ type: 'strip', targetId: t.id, removed });
    }
  }

  private handleCleanseEffect(
    actor: BattleUnit,
    eff: Extract<SkillEffect, { type: 'cleanse' }>,
    primary: BattleUnit[],
    events: BattleEvent[]
  ) {
    const targets = this.resolveScope(actor, eff.scope, primary);
    for (const t of targets) {
      if (!t.alive) continue;
      const removed: StatusId[] = [];
      const limit = eff.count === undefined ? Infinity : eff.count;
      // 优先净化控制类效果
      const ordered: StatusId[] = ['STUN', 'FREEZE', 'DEF_DOWN', 'ATK_DOWN', 'SPD_DOWN', 'BURN', 'POISON'];
      for (const id of ordered) {
        if (removed.length >= limit) break;
        if (t.statuses[id]) {
          delete t.statuses[id];
          removed.push(id);
        }
      }
      if (removed.length > 0) events.push({ type: 'cleanse', targetId: t.id, removed });
    }
  }

  private handleAtbEffect(
    actor: BattleUnit,
    eff: Extract<SkillEffect, { type: 'atb' }>,
    primary: BattleUnit[],
    events: BattleEvent[]
  ) {
    const targets = this.resolveScope(actor, eff.scope, primary);
    for (const t of targets) {
      if (!t.alive) continue;
      const chance = eff.chance ?? 1;
      if (chance < 1 && this.rng() >= chance) {
        events.push({ type: 'atb', targetId: t.id, delta: eff.delta, atbAfter: t.atb, applied: false });
        continue;
      }
      this.changeAtb(t, eff.delta, events, true);
    }
  }

  private changeAtb(target: BattleUnit, delta: number, events: BattleEvent[], force: boolean) {
    if (!target.alive) return;
    if (!force && this.rng() >= 1) {
      events.push({ type: 'atb', targetId: target.id, delta, atbAfter: target.atb, applied: false });
      return;
    }
    const before = target.atb;
    target.atb = clamp(target.atb + delta * 1000, 0, 1000);
    events.push({ type: 'atb', targetId: target.id, delta, atbAfter: target.atb, applied: true });
  }

  /** 回合结束时：本回合新获得的增益不扣回合，其余状态回合数 -1，到期移除 */
  private tickEndOfTurn(unit: BattleUnit, events: BattleEvent[]) {
    for (const key of Object.keys(unit.statuses) as StatusId[]) {
      const st = unit.statuses[key];
      if (!st) continue;
      if (st.fresh) {
        st.fresh = false;
        continue;
      }
      st.turns -= 1;
      if (st.turns <= 0) {
        delete unit.statuses[key];
        events.push({ type: 'statusExpire', targetId: unit.id, status: key });
      }
    }
  }

  /** 汇总 MVP（我方造成伤害最高者） */
  getMvp(): { unitId: string; speciesId: string; name: string; damage: number } | undefined {
    let best: BattleUnit | undefined;
    let bestDmg = 0;
    for (const u of this.units) {
      if (u.side !== 'ally') continue;
      const dmg = this.unitStats[u.id]?.damage ?? 0;
      if (dmg > bestDmg) {
        bestDmg = dmg;
        best = u;
      }
    }
    if (!best) return undefined;
    return { unitId: best.id, speciesId: best.speciesId, name: best.name, damage: bestDmg };
  }

  /** 我方全体战斗统计（伤害 / 治疗 / 承伤），供结算面板展示 */
  getAllyStats(): BattleStatLine[] {
    return this.units
      .filter((u) => u.side === 'ally')
      .map((u) => {
        const st = this.unitStats[u.id];
        return {
          unitId: u.id,
          speciesId: u.speciesId,
          name: u.name,
          damage: st?.damage ?? 0,
          healing: st?.healing ?? 0,
          taken: st?.taken ?? 0,
        };
      });
  }
}

export { ELEMENTS };
