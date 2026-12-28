import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { Bar, Btn, ElementBadge, Icon, Modal, Sprite, Stars, Tag, elementVars } from '../components/ui';
import { HdSprite } from '../components/HdSprite';
import { HD_PROTOTYPE_IDS, isHdPreviewEnabled } from '../art/hd';
import type { SpriteAnimName } from '../art/frames';
import { runeMainShort, runeVars } from '../components/RuneCard';
import { useGame, monsterStats } from '../game/store';
import { useUi } from '../game/uiStore';
import { getSpecies } from '../data/species';
import { loreOf } from '../data/lore';
import { RUNE_SETS, SLOT_NAMES } from '../data/runes';
import { ELEMENTS, AWAKEN_STAT_PCT, POTION_EXP, POTION_META, ROLES, STAR_UP_COST, formatNum } from '../game/constants';
import { computeBaseStats, maxLevelOf, runesOfMonster } from '../game/stats';
import { SKILL_MAX_LEVEL, maxSkillLevelForStar, skillLevelOf, skillUpgradeCost } from '../game/skills';
import {
  AWAKEN_COST,
  CONTRACT_TAG_LABEL,
  STONE_NAME,
  activeBranch,
  awakenRequirements,
  awakenText,
  branchText,
  branchesOf,
  canSignStar,
  contractResetRefund,
  contractSignCost,
  contractSkillDesc,
} from '../game/contracts';
import { unitExpProgress } from '../game/progression';
import { playSfx } from '../audio/sfx';
import type { PresetSlot } from '../game/types';

/** 配装方案保存时间：MM-DD HH:mm */
function formatPresetTime(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

const PRESET_SLOTS: { slot: PresetSlot; label: string }[] = [
  { slot: 'a', label: 'A' },
  { slot: 'b', label: 'B' },
];

export function MonsterDetailModal() {
  const id = useUi((s) => s.monsterDetailId);
  const close = useUi((s) => s.closeMonster);
  const openRune = useUi((s) => s.openRune);
  const openStarUp = useUi((s) => s.openStarUp);
  const openConfirm = useUi((s) => s.openConfirm);
  const toast = useUi((s) => s.toast);
  const setTab = useUi((s) => s.setTab);
  const [emptyHint, setEmptyHint] = useState(false);
  const [pickerSlot, setPickerSlot] = useState<number | null>(null);
  const [hdAnim, setHdAnim] = useState<SpriteAnimName>('idle');
  const [hdToken, setHdToken] = useState(0);
  /** 觉醒成功态（光环演出，参照升星成功态） */
  const [awakenedNow, setAwakenedNow] = useState(false);

  const monsters = useGame((s) => s.monsters);
  const team = useGame((s) => s.team);
  const runes = useGame((s) => s.runes);
  const items = useGame((s) => s.items);
  const gold = useGame((s) => s.resources.gold);
  const runeDust = useGame((s) => s.resources.runeDust);
  const stones = useGame((s) => s.resources.contractStones);
  const runePresets = useGame((s) => s.runePresets);

  useEffect(() => {
    setEmptyHint(false);
    setPickerSlot(null);
    setHdAnim('idle');
    setAwakenedNow(false);
  }, [id]);

  const monster = monsters.find((m) => m.id === id);
  if (!monster) return null;

  const sp = getSpecies(monster.speciesId);
  const el = ELEMENTS[sp.element];
  const stats = monsterStats({ runes }, monster);
  const base = computeBaseStats(sp, monster.star, monster.level);
  const maxLv = maxLevelOf(monster.star);
  const isMaxLv = monster.level >= maxLv;
  const exp = unitExpProgress(monster);
  const inTeam = team.includes(monster.id);
  const equippedRunes = runesOfMonster(monster, runes);

  const toggleLock = () => {
    useGame.getState().toggleLock(monster.id);
    playSfx('click');
    toast(monster.locked ? '已解除锁定' : '已锁定（不会被自动出售或作为素材）', 'info');
  };

  const toggleTeam = () => {
    if (inTeam) {
      useGame.getState().setTeam(team.filter((x) => x !== monster.id));
      playSfx('cancel');
      toast(`${sp.name} 已下阵`, 'info');
    } else {
      if (team.length >= 4) {
        playSfx('error');
        toast('队伍已满（最多 4 只），请先下阵其他灵兽', 'error');
        return;
      }
      useGame.getState().setTeam([...team, monster.id]);
      playSfx('confirm');
      toast(`${sp.name} 已上阵`, 'success');
    }
  };

  const quickEquip = () => {
    const n = useGame.getState().quickEquip(monster.id);
    if (n > 0) setEmptyHint(false);
    playSfx('upgrade');
    toast(n > 0 ? `已为 ${sp.name} 自动装备 ${n} 件符文` : '背包里没有适合它的闲置符文', n > 0 ? 'success' : 'info');
  };

  const usePotion = (size: 'small' | 'medium' | 'large') => {
    const meta = POTION_META[size];
    const res = useGame.getState().usePotion(monster.id, size);
    if (!res) {
      playSfx('error');
      toast(isMaxLv ? '已达当前星级等级上限，请先升星' : `${meta.name}不足`, 'error');
      return;
    }
    playSfx(res.levelsGained > 0 ? 'upgrade' : 'confirm');
    toast(
      res.levelsGained > 0
        ? `使用${meta.name}：Lv.${res.from} → Lv.${res.to}（+${res.levelsGained} 级）`
        : `使用${meta.name}：获得 ${POTION_EXP[size]} 经验`,
      'success'
    );
  };

  // P1-15：批量使用灵露直到满级或灵露耗尽（优先用低阶，避免溢出浪费）
  const usePotionsToMax = () => {
    if (isMaxLv) {
      playSfx('error');
      toast('已达当前星级等级上限，请先升星', 'error');
      return;
    }
    const from = monster.level;
    let used = 0;
    let lastTo = from;
    for (let guard = 0; guard < 300; guard++) {
      const st = useGame.getState();
      const cur = st.monsters.find((x) => x.id === monster.id);
      if (!cur || cur.level >= maxLevelOf(cur.star)) break;
      const size = (['small', 'medium', 'large'] as const).find((sz) => {
        const key = POTION_META[sz].key as keyof typeof st.items;
        return st.items[key] > 0;
      });
      if (!size) break;
      const res = st.usePotion(monster.id, size);
      if (!res) break;
      used += 1;
      lastTo = res.to;
    }
    if (used === 0) {
      playSfx('error');
      toast('没有可用灵露，去冒险或商店获取吧', 'error');
      return;
    }
    playSfx('upgrade');
    toast(`批量使用灵露 ${used} 瓶：Lv.${from} → Lv.${lastTo}`, 'success');
  };

  // P1-17：空槽位可选符文列表（同槽位、未被装备，按星级/等级降序）
  const pickerRunes = pickerSlot
    ? runes
        .filter((r) => r.slot === pickerSlot && !r.equippedBy)
        .sort((a, b) => b.grade - a.grade || b.level - a.level)
    : [];

  const equipFromPicker = (runeId: string, label: string) => {
    const ok = useGame.getState().equipRune(runeId, monster.id);
    if (!ok) {
      playSfx('error');
      toast('装备失败，请重试', 'error');
      return;
    }
    playSfx('confirm');
    toast(`已为 ${sp.name} 装备 ${label}`, 'success');
    setPickerSlot(null);
    setEmptyHint(false);
  };

  const monsterPresets = runePresets[monster.id];

  const savePreset = (slot: PresetSlot, label: string) => {
    const ok = useGame.getState().saveRunePreset(monster.id, slot);
    if (!ok) {
      playSfx('error');
      toast('当前没有可保存的装备', 'error');
      return;
    }
    const saved = useGame.getState().runePresets[monster.id]?.[slot];
    const n = saved ? Object.keys(saved.runes).length : 0;
    playSfx('confirm');
    toast(`已保存方案 ${label}（${n} 件）`, 'success');
  };

  const applyPreset = (slot: PresetSlot, label: string) => {
    const n = useGame.getState().applyRunePreset(monster.id, slot);
    if (n <= 0) {
      playSfx('error');
      toast('方案已失效或为空', 'error');
      return;
    }
    playSfx('upgrade');
    toast(`已应用方案 ${label}（${n} 件）`, 'success');
  };

  const deletePreset = (slot: PresetSlot, label: string) => {
    const ok = useGame.getState().deleteRunePreset(monster.id, slot);
    if (!ok) {
      playSfx('error');
      toast('方案已失效或为空', 'error');
      return;
    }
    playSfx('cancel');
    toast(`已删除方案 ${label}`, 'info');
  };

  // ============ 星契契约 × 觉醒 ============
  const branches = branchesOf(monster.speciesId);
  const curBranch = activeBranch(monster);
  const reqs = awakenRequirements(monster);
  const canStarContract = canSignStar(monster.star);
  const canAwaken =
    !monster.awakened &&
    reqs.every((r) => r.ok) &&
    gold >= AWAKEN_COST.gold &&
    runeDust >= AWAKEN_COST.runeDust &&
    stones >= AWAKEN_COST.stones;

  const failText = (reason?: string) =>
    reason === 'star'
      ? '达到 4★ 后才能签订星契契约'
      : reason === 'gold'
        ? '金币不足'
        : reason === 'stones'
          ? `${STONE_NAME}不足，可刷取契约本或剧情副本`
          : reason === 'dust'
            ? '符文粉尘不足'
            : reason === 'level'
              ? '需要满级 Lv.30'
              : reason === 'contract'
                ? '需要先签订星契契约'
                : reason === 'awakened'
                  ? '已觉醒（觉醒不可逆转）'
                  : '该分支已生效';

  const onSign = (branchId: string, name: string) => {
    const res = useGame.getState().signContract(monster.id, branchId);
    if (!res.ok || !res.cost) {
      playSfx('error');
      toast(failText(res.reason), 'error');
      return;
    }
    playSfx('upgrade');
    toast(
      `${res.switched ? '已切换' : '已签订'}星契契约·${name}（-${formatNum(res.cost.gold)} 金币 / -${res.cost.stones} ${STONE_NAME}）`,
      'success'
    );
  };

  const onResetContract = (name: string) => {
    const refund = contractResetRefund(sp.baseStar);
    openConfirm({
      title: '重置星契契约',
      message: `确定重置「${name}」吗？\n将回到未签订状态并退还 ${formatNum(refund)} 金币（${STONE_NAME}不退）；已觉醒的灵兽重置后契约觉醒形态失效（觉醒本身不可逆）。`,
      confirmLabel: '重置',
      danger: true,
      onConfirm: () => {
        const res = useGame.getState().resetContract(monster.id);
        if (!res.ok) {
          playSfx('error');
          toast('当前没有已签订的契约', 'error');
          return;
        }
        playSfx('cancel');
        toast(`已重置星契契约，退还 ${formatNum(res.refund ?? 0)} 金币`, 'info');
      },
    });
  };

  const onAwaken = () => {
    openConfirm({
      title: '觉醒',
      message: `确定让「${sp.name}」觉醒吗？\n消耗 ${formatNum(AWAKEN_COST.gold)} 金币 + ${AWAKEN_COST.runeDust} 符文粉尘 + ${AWAKEN_COST.stones} ${STONE_NAME}；觉醒不可逆转，将获得全属性 +${Math.round(AWAKEN_STAT_PCT * 100)}%、3 技能质变与契约觉醒形态。`,
      confirmLabel: '觉醒',
      onConfirm: () => {
        const res = useGame.getState().awaken(monster.id);
        if (!res.ok) {
          playSfx('error');
          toast(failText(res.reason), 'error');
          return;
        }
        playSfx('starup');
        toast(`${sp.name} 觉醒成功！`, 'reward');
        setAwakenedNow(true);
      },
    });
  };

  if (awakenedNow) {
    const txt = curBranch ? branchText(curBranch, sp) : null;
    return (
      <Modal
        title={`觉醒成功 · ${sp.name}`}
        onClose={close}
        testId="awaken-modal"
        footer={
          <Btn grow onClick={close} testId="awaken-ok">
            完成
          </Btn>
        }
      >
        <div className="tc" data-testid="awaken-success" style={{ padding: '12px 6px' }}>
          <div className="awaken-stage" data-testid="awaken-aura">
            <span className="awaken-ring" />
            <Sprite speciesId={monster.speciesId} scale={6} size={88} anim="idle" />
          </div>
          <div className="fs16 t-gold bold mt8">觉醒成功！</div>
          <div className="fs12 mt6">
            {sp.name} 全属性 +{Math.round(AWAKEN_STAT_PCT * 100)}%（生命 / 攻击 / 防御）
          </div>
          <div className="fs11 t-muted mt4">技能质变：{awakenText(sp)}</div>
          {txt && curBranch && (
            <div className="fs11 t-gold mt4" data-testid="awaken-branch-t2">
              契约觉醒形态「{curBranch.name}」已生效：{txt.tier2}
            </div>
          )}
          <div className="fs10 t-muted mt6">觉醒不可逆转；专属立绘将在后续美术版本中更新（当前为光环演出）。</div>
        </div>
      </Modal>
    );
  }

  const pct = (v: number) => `${Number(v.toFixed(1))}%`;
  /** 附加属性文本（符文/套装加成），无加成或四舍五入为 0 时省略 */
  const addText = (total: number, baseVal: number, fmt: (v: number) => string): string | null => {
    const d = total - baseVal;
    if (!(d > 0)) return null;
    const s = fmt(d);
    return /^0(\.0+)?%?$/.test(s) ? null : `+${s}`;
  };

  const statCells: { k: string; base: string; add: string | null }[] = [
    { k: '生命', base: formatNum(base.hp), add: addText(stats.hp, base.hp, formatNum) },
    { k: '攻击', base: formatNum(base.atk), add: addText(stats.atk, base.atk, formatNum) },
    { k: '防御', base: formatNum(base.def), add: addText(stats.def, base.def, formatNum) },
    { k: '速度', base: String(base.spd), add: addText(stats.spd, base.spd, formatNum) },
    { k: '暴击率', base: pct(base.critRate), add: addText(stats.critRate, base.critRate, pct) },
    { k: '暴击伤害', base: pct(base.critDmg), add: addText(stats.critDmg, base.critDmg, pct) },
    { k: '效果命中', base: pct(base.acc), add: addText(stats.acc, base.acc, pct) },
    { k: '效果抵抗', base: pct(base.res), add: addText(stats.res, base.res, pct) },
  ];
  if (stats.lifesteal > 0) statCells.push({ k: '吸血', base: '0%', add: `+${(stats.lifesteal * 100).toFixed(0)}%` });
  if (stats.violentChance > 0) statCells.push({ k: '暴走概率', base: '0%', add: `+${(stats.violentChance * 100).toFixed(0)}%` });
  if (stats.counterChance > 0) statCells.push({ k: '反击概率', base: '0%', add: `+${(stats.counterChance * 100).toFixed(0)}%` });

  return (
    <Modal
      title={`${sp.name}「${sp.title}」`}
      onClose={close}
      testId="monster-modal"
      headExtra={
        <button type="button" className="x-btn" title={monster.locked ? '解除锁定' : '锁定'} onClick={toggleLock} data-testid="monster-lock">
          <Icon name={monster.locked ? 'lock' : 'unlock'} size={16} />
        </button>
      }
      footer={
        <>
          <Btn
            variant="blue"
            grow
            size="sm"
            sfx={null}
            testId="monster-quick-equip"
            className={emptyHint ? 'tut-pulse' : ''}
            onClick={quickEquip}
          >
            <Icon name="auto" size={14} /> 一键配装
          </Btn>
          <Btn variant="secondary" grow size="sm" sfx="click" testId="monster-starup" onClick={() => openStarUp(monster.id)}>
            <Icon name="up" size={14} /> 升星
          </Btn>
          <Btn variant={inTeam ? 'ghost' : 'green'} grow size="sm" sfx={null} testId="monster-team-toggle" onClick={toggleTeam}>
            <Icon name={inTeam ? 'down' : 'up'} size={14} /> {inTeam ? '下阵' : '上阵'}
          </Btn>
        </>
      }
    >
      {/* 头部 */}
      <div className="detail-hero mb8" style={elementVars(sp.element, 0.75) as CSSProperties}>
        <div className={`detail-art ${monster.star >= 5 ? 'star-aura' : ''} ${monster.awakened ? 'awaken-aura' : ''}`}>
          <div className="da-el">
            <ElementBadge element={sp.element} size="lg" />
          </div>
          <Sprite speciesId={monster.speciesId} scale={6} size={94} anim="idle" />
        </div>
        <div className="detail-info">
          <div className="detail-name">
            {sp.name}
            <small>「{sp.title}」</small>
          </div>
          <Stars count={monster.star} max={6} size="lg" />
          <div className="row wrap gap4 mt4">
            <Tag color="dark">{el.name}属性</Tag>
            <Tag color="dark">{ROLES[sp.role].name}型</Tag>
            {inTeam && <Tag color="gold">出战中</Tag>}
            {monster.awakened && <Tag color="gold">已觉醒</Tag>}
            {sp.isFodder && <Tag color="green">升星素材</Tag>}
            {monster.locked && <Tag color="blue">已锁定</Tag>}
          </div>
          <div className="row gap6 mt6">
            <Icon name="sword" size={14} />
            <span className="fs11 t-muted">战力</span>
            <span className="t-gold bold">{formatNum(stats.power)}</span>
          </div>
        </div>
      </div>

      {/* HD 原型预览（仅评估用；战斗内仍使用现行 16~20px 占位立绘） */}
      {HD_PROTOTYPE_IDS.includes(monster.speciesId) && isHdPreviewEnabled() && (
        <div className="panel tight dark mb8" data-testid="hd-prototype">
          <div className="row between mb4">
            <span className="fs12 t-gold">HD 原型预览（评估用）</span>
            <span className="fs10 t-muted">48×48 画布 · 40×40 安全区 · 2× 整数放大</span>
          </div>
          <div className="hd-proto-grid">
            <div className="hd-proto-cell">
              <Sprite speciesId={monster.speciesId} scale={4} size={80} anim="idle" />
              <span className="fs10 t-muted">现行 20px 占位（4× = 80px）</span>
            </div>
            <div className="hd-proto-cell">
              <HdSprite speciesId={monster.speciesId} anim={hdAnim} playToken={hdToken} size={96} />
              <span className="fs10 t-muted">HD 原型 48×48（安全区 → 80px）</span>
            </div>
          </div>
          <div className="row wrap gap6 mt6">
            {(['idle', 'attack', 'hit'] as const).map((a) => (
              <Btn
                key={a}
                size="xs"
                variant={hdAnim === a ? 'gold' : 'secondary'}
                sfx={null}
                testId={`hd-anim-${a}`}
                onClick={() => {
                  setHdAnim(a);
                  setHdToken((t) => t + 1);
                }}
              >
                {a === 'idle' ? '待机' : a === 'attack' ? '攻击' : '受击'}
              </Btn>
            ))}
            <span className="fs10 t-muted">仅原型评估，战斗仍用现行立绘</span>
          </div>
        </div>
      )}

      {/* 等级 */}
      <div className="panel tight dark mb8">
        <div className="row between mb4">
          <span className="fs12">
            Lv.<span className="t-gold bold">{monster.level}</span>
            <span className="t-dim"> / {maxLv}</span>
            {isMaxLv && <Tag color="gold" className="mt4">已满级</Tag>}
          </span>
          <span className="fs11 t-muted">{exp.isMax ? '可升星' : `经验 ${monster.exp}/${exp.need}`}</span>
        </div>
        <Bar kind="exp" value={exp.isMax ? 1 : monster.exp} max={exp.isMax ? 1 : exp.need} />
        {isMaxLv && monster.star < 6 && (
          <div className="fs11 t-gold mt6">
            已达到 {monster.star}★ 等级上限，前往「升星」突破到 {monster.star + 1}★（需要 {STAR_UP_COST[monster.star] ?? 0} 只同星级素材）
          </div>
        )}
      </div>

      {/* 灵露 */}
      <div className="fs12 t-gold mb6">使用灵露升级</div>
      <div className="potion-row mb8">
        {(['small', 'medium', 'large'] as const).map((size) => {
          const meta = POTION_META[size];
          const count = items[meta.key as keyof typeof items];
          return (
            <button
              key={size}
              type="button"
              className="potion-btn"
              disabled={count <= 0 || isMaxLv}
              data-testid={`potion-${size}`}
              onClick={() => usePotion(size)}
            >
              <Icon name="potion" size={22} />
              <span style={{ color: meta.color }}>{meta.name}</span>
              <span className="pb-exp">+{POTION_EXP[size]} EXP</span>
              <span className="pb-count">持有 {count}</span>
            </button>
          );
        })}
      </div>
      <div className="row between gap6 mb8">
        <Btn
          size="xs"
          variant="secondary"
          sfx="click"
          testId="potion-max"
          disabled={isMaxLv || items.potionSmall + items.potionMedium + items.potionLarge <= 0}
          onClick={usePotionsToMax}
        >
          <Icon name="potion" size={12} /> 一键用灵露升满
        </Btn>
        <span className="fs10 t-muted">持有：小 {items.potionSmall} / 中 {items.potionMedium} / 大 {items.potionLarge}</span>
      </div>

      {/* 属性：基础属性（白）+ 附加属性（绿） */}
      <div className="row between mb6">
        <span className="fs12 t-gold">属性面板</span>
        <span className="fs12 t-muted" data-testid="stat-legend">
          基础<span className="t-green"> + 附加</span>
        </span>
      </div>
      <div className="stat-grid mb8" data-testid="monster-stats">
        {statCells.map((c) => (
          <div key={c.k} className="stat-cell">
            <span className="k">{c.k}</span>
            <span className="vals">
              <span className="v">{c.base}</span>
              {c.add && (
                <span className="v-add" data-testid={`stat-add-${c.k}`}>
                  {c.add}
                </span>
              )}
            </span>
          </div>
        ))}
      </div>

      {/* 队长技 */}
      {sp.leader && (
        <div className="panel tight dark mb8">
          <div className="row gap6">
            <Icon name="crown" size={16} />
            <span className="fs12 t-gold">队长技</span>
            <Tag color="purple">队伍第一位生效</Tag>
          </div>
          <div className="fs12 mt4">{sp.leader.desc}</div>
        </div>
      )}

      {/* 符文 */}
      <div className="row between mb6">
        <span className="fs12 t-gold">符文（{equippedRunes.length}/6）</span>
        {stats.activeSets.length > 0 && (
          <span className="row gap4 wrap">
            {stats.activeSets.map((as) => (
              <Tag key={as.setId} color="gold">
                {RUNE_SETS[as.setId].name} {as.count}件
              </Tag>
            ))}
          </span>
        )}
      </div>
      {emptyHint && (
        <div className="tut-guide mb8" data-testid="rune-empty-guide">
          <div className="fs11" style={{ lineHeight: 1.55 }}>
            空槽位：点击下方『一键配装』自动装备最优符文，或前往符文背包手动选择
          </div>
          <div className="mt6">
            <Btn
              size="xs"
              variant="secondary"
              sfx="click"
              testId="rune-empty-guide-bag"
              onClick={() => {
                setTab('runes');
                close();
              }}
            >
              <Icon name="rune" size={12} /> 前往符文背包
            </Btn>
          </div>
        </div>
      )}
      <div className="rune-slots mb8">
        {[1, 2, 3, 4, 5, 6].map((slot) => {
          const rid = monster.runes[slot];
          const rune = rid ? runes.find((r) => r.id === rid) : undefined;
          if (!rune) {
            return (
              <div
                key={slot}
                className="rune-slot-box"
                data-testid={`monster-rune-empty-${slot}`}
                onClick={() => {
                  playSfx('click');
                  setEmptyHint(true);
                  setPickerSlot(slot);
                }}
              >
                <span className="slot-label">{slot}·{SLOT_NAMES[slot]}</span>
                <Icon name="plus" size={18} />
                <span>空槽位</span>
              </div>
            );
          }
          const set = RUNE_SETS[rune.setId];
          return (
            <div
              key={slot}
              className="rune-slot-box filled"
              style={runeVars(rune) as CSSProperties}
              data-testid={`monster-rune-slot-${slot}`}
              onClick={() => {
                playSfx('click');
                openRune(rune.id);
              }}
            >
              <span className="slot-label">{slot}·{SLOT_NAMES[slot]}</span>
              <div className="rune-icon" style={{ width: 30, height: 30 }}>
                <Icon name={set.icon} size={22} />
              </div>
              <span className="fs10" style={{ color: set.color, lineHeight: 1.2 }}>{set.name} +{rune.level}</span>
              <span className="fs10 t-muted" style={{ lineHeight: 1.2 }}>{runeMainShort(rune)}</span>
            </div>
          );
        })}
      </div>
      {pickerSlot !== null && (
        <div className="panel tight dark mb8 rune-picker" data-testid="rune-picker">
          <div className="row between mb6">
            <span className="fs12 t-gold">{pickerSlot}·{SLOT_NAMES[pickerSlot]} 可选符文（{pickerRunes.length}）</span>
            <button type="button" className="fs11 t-muted" style={{ textDecoration: 'underline' }} onClick={() => setPickerSlot(null)}>
              收起
            </button>
          </div>
          {pickerRunes.length === 0 ? (
            <div className="fs11 t-muted">背包中没有该槽位的闲置符文，去符文秘境刷取，或卸下其他灵兽的符文。</div>
          ) : (
            <div className="rune-pick-list">
              {pickerRunes.map((r) => {
                const set = RUNE_SETS[r.setId];
                return (
                  <button
                    key={r.id}
                    type="button"
                    className="rune-pick-item"
                    style={runeVars(r) as CSSProperties}
                    data-testid={`rune-pick-${r.id}`}
                    onClick={() => equipFromPicker(r.id, `${set.name} ${r.grade}★ +${r.level}`)}
                  >
                    <span className="rpi-name" style={{ color: set.color }}>{set.name} {r.grade}★ +{r.level}</span>
                    <span className="fs10 t-muted">{runeMainShort(r)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
      {stats.activeSets.length > 0 && (
        <div className="panel tight dark mb8">
          {stats.activeSets.map((as) => (
            <div key={as.setId} className="set-bonus-line active">
              [{RUNE_SETS[as.setId].name}] {as.lines.join('；')}
            </div>
          ))}
        </div>
      )}

      {/* 配装方案 A/B */}
      <div className="fs12 t-gold mb6">配装方案</div>
      <div className="preset-panel mb8" data-testid="preset-panel">
        {PRESET_SLOTS.map(({ slot, label }) => {
          const preset = monsterPresets?.[slot];
          const count = preset ? Object.keys(preset.runes).length : 0;
          const hasEquipped = equippedRunes.length > 0;
          return (
            <div key={slot} className={`preset-card ${preset ? 'saved' : 'empty'}`}>
              <div className="preset-info">
                <div className="preset-name">方案 {label}</div>
                <div className="preset-status fs10">
                  {preset ? (
                    <>
                      <span className="t-gold">已保存 {count} 件</span>
                      <span className="ps-time"> · {formatPresetTime(preset.savedAt)}</span>
                    </>
                  ) : (
                    <span className="ps-time">空</span>
                  )}
                </div>
              </div>
              <div className="preset-actions">
                <Btn
                  size="xs"
                  variant="secondary"
                  sfx={null}
                  testId={`preset-save-${slot}`}
                  disabled={!hasEquipped}
                  title={hasEquipped ? `将当前装备保存为方案 ${label}` : '当前没有可保存的装备'}
                  onClick={() => savePreset(slot, label)}
                >
                  保存
                </Btn>
                <Btn
                  size="xs"
                  variant="blue"
                  sfx={null}
                  testId={`preset-apply-${slot}`}
                  disabled={!preset}
                  title={preset ? `一键穿上方案 ${label}` : `方案 ${label} 为空`}
                  onClick={() => applyPreset(slot, label)}
                >
                  应用
                </Btn>
                <Btn
                  size="xs"
                  variant="red"
                  sfx={null}
                  testId={`preset-delete-${slot}`}
                  disabled={!preset}
                  title={preset ? `删除方案 ${label}` : `方案 ${label} 为空`}
                  onClick={() => deletePreset(slot, label)}
                >
                  删除
                </Btn>
              </div>
            </div>
          );
        })}
      </div>

      {/* 星契契约 × 觉醒（2026-12-28）：每只固定 3 分支；tier1 4★ 可签订，tier2 觉醒后生效 */}
      <div className="row between mb6">
        <span className="fs12 t-gold">星契契约</span>
        <span className="fs10 t-muted" data-testid="contract-stones">
          {STONE_NAME} {stones}
        </span>
      </div>
      <div className="contract-panel mb8" data-testid="contract-panel">
        {!canStarContract && (
          <div className="fs10 t-dim mb4" data-testid="contract-locked">
            达到 4★ 后可签订星契契约（当前 {monster.star}★）
          </div>
        )}
        {branches.map((br) => {
          const on = monster.contract === br.id;
          const txt = branchText(br, sp);
          const cost = contractSignCost(sp.baseStar, !!monster.contract && !on);
          const affordable = gold >= cost.gold && stones >= cost.stones;
          return (
            <div key={br.id} className={`contract-card ${on ? 'on' : ''}`} data-testid={`contract-branch-${br.id}`}>
              <div className="row between gap6">
                <span className="row gap4 wrap fs12 bold">
                  {br.name}
                  <Tag color="dark">{CONTRACT_TAG_LABEL[br.tag]}</Tag>
                  {on && <Tag color="gold">已生效</Tag>}
                </span>
                {on ? (
                  <Btn
                    size="xs"
                    variant="red"
                    sfx={null}
                    testId={`contract-reset-${br.id}`}
                    onClick={() => onResetContract(br.name)}
                  >
                    重置
                  </Btn>
                ) : (
                  <Btn
                    size="xs"
                    variant={canStarContract && affordable ? 'gold' : 'secondary'}
                    sfx={null}
                    disabled={!canStarContract || !affordable}
                    testId={`contract-sign-${br.id}`}
                    onClick={() => onSign(br.id, br.name)}
                  >
                    {monster.contract ? '切换' : '签订'}（{formatNum(cost.gold)} 金币+{cost.stones} {STONE_NAME}）
                  </Btn>
                )}
              </div>
              <div className="fs10 t-muted mt2">契约：{txt.tier1}</div>
              <div className={`fs10 mt2 ${monster.awakened && on ? 't-gold' : 't-dim'}`} data-testid={`contract-t2-${br.id}`}>
                觉醒形态：{txt.tier2}
                {!monster.awakened ? '（觉醒后解锁）' : on ? '' : '（签订后生效）'}
              </div>
            </div>
          );
        })}
      </div>

      <div className="panel tight dark mb8" data-testid="awaken-panel">
        <div className="row between mb4">
          <span className="fs12 t-gold">
            <Icon name="star" size={14} /> 觉醒
          </span>
          {monster.awakened ? <Tag color="gold">已觉醒</Tag> : <Tag color="dark">不可逆</Tag>}
        </div>
        {monster.awakened ? (
          <div className="fs11" data-testid="awaken-done">
            生命 / 攻击 / 防御 +{Math.round(AWAKEN_STAT_PCT * 100)}%；技能质变：{awakenText(sp)}
            <div className="fs10 t-dim mt2">专属立绘将在后续美术版本中更新（当前为光环演出）。</div>
          </div>
        ) : (
          <>
            <div className="col gap2 mb4">
              {reqs.map((r) => (
                <div key={r.key} className={`fs11 ${r.ok ? 't-green' : 't-red'}`} data-testid={`awaken-req-${r.key}`}>
                  {r.ok ? '✓' : '✗'} {r.text}
                </div>
              ))}
            </div>
            <div className="fs10 t-muted mb4" style={{ lineHeight: 1.5 }}>
              觉醒后：生命 / 攻击 / 防御 +{Math.round(AWAKEN_STAT_PCT * 100)}%，3 技能质变「{awakenText(sp)}
              」，并解锁已签契约分支的觉醒形态。觉醒不可逆转。
            </div>
            <div className="row between gap6 wrap">
              <span className="fs10 t-muted">
                消耗：{formatNum(AWAKEN_COST.gold)} 金币 + {AWAKEN_COST.runeDust} 粉尘 + {AWAKEN_COST.stones} {STONE_NAME}
              </span>
              <Btn size="xs" variant={canAwaken ? 'gold' : 'secondary'} sfx={null} disabled={!canAwaken} testId="awaken-btn" onClick={onAwaken}>
                觉醒
              </Btn>
            </div>
          </>
        )}
      </div>

      {/* 技能（可升级：只放大倍率 / 系数 / 概率，不动冷却；上限随星级解锁） */}
      <div className="row between mb6">
        <span className="fs12 t-gold">技能</span>
        <span className="fs10 t-muted">升级消耗金币，技能上限随星级解锁；契约 / 觉醒会同步改写技能效果</span>
      </div>
      {sp.skills.map((sk, i) => {
        const lv = skillLevelOf(monster, sk.id);
        const cap = maxSkillLevelForStar(monster.star);
        const cost = skillUpgradeCost(monster.star, lv);
        const desc = contractSkillDesc(monster, sk, lv);
        const onUpgrade = () => {
          const res = useGame.getState().upgradeSkill(monster.id, sk.id);
          if (!res) {
            playSfx('error');
            toast(gold < (cost ?? 0) ? '金币不足，无法升级技能' : '已达当前星级的技能上限', 'error');
            return;
          }
          playSfx('upgrade');
          toast(`${sk.name} 升至 Lv.${res.level}（-${formatNum(res.cost)} 金币）`, 'success');
        };
        return (
          <div key={sk.id} className="skill-item" data-testid={`skill-item-${i}`}>
            <div className="skill-icon">
              <Icon name={sk.icon} size={22} />
            </div>
            <div className="grow">
              <div className="row gap6 wrap">
                <span className="sk-name">{sk.name}</span>
                <Tag color={i === 0 ? 'dark' : 'blue'}>{i === 0 ? '普通攻击' : sk.cooldown > 0 ? `冷却 ${sk.cooldown} 回合` : '主动'}</Tag>
                {sk.aoe && <Tag color="purple">群体</Tag>}
                <span data-testid={`skill-lv-${i}`}>
                  <Tag color={lv > 1 ? 'gold' : 'dark'}>
                    Lv.{lv}/{cap}
                  </Tag>
                </span>
              </div>
              <div className="sk-desc">{desc}</div>
              {cost !== null && (
                <div className="fs10 t-muted mt2" data-testid={`skill-next-${i}`}>
                  下一级 Lv.{lv + 1}：{contractSkillDesc(monster, sk, lv + 1)}
                </div>
              )}
              {cost !== null ? (
                <div className="row gap6 mt4">
                  <Btn
                    size="xs"
                    variant="gold"
                    sfx={null}
                    testId={`skill-up-${i}`}
                    disabled={gold < cost}
                    title={gold < cost ? '金币不足' : `升至 Lv.${lv + 1}`}
                    onClick={onUpgrade}
                  >
                    <Icon name="up" size={12} /> 升级（{formatNum(cost)} 金币）
                  </Btn>
                </div>
              ) : (
                <div className="fs10 t-muted mt4" data-testid={`skill-cap-${i}`}>
                  {lv >= SKILL_MAX_LEVEL
                    ? '已满级'
                    : `已达 ${monster.star}★ 技能上限 Lv.${cap}，升星后上限提升`}
                </div>
              )}
            </div>
          </div>
        );
      })}

      {/* 故事 */}
      <div className="fs12 t-gold mb6">灵兽档案</div>
      <div className="fs11 t-muted" style={{ lineHeight: 1.65 }}>{loreOf(sp.id)}</div>
    </Modal>
  );
}
