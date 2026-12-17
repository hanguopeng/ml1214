import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { Btn, ElementBadge, Icon, Modal, Sprite, Stars, Tag } from '../components/ui';
import { runeVars } from '../components/RuneCard';
import { useGame, monsterStats } from '../game/store';
import { useUi } from '../game/uiStore';
import { getSpecies } from '../data/species';
import { RUNE_SETS, RUNE_STAT_LABEL, PERCENT_STATS, SLOT_NAMES } from '../data/runes';
import { formatNum } from '../game/constants';
import { MAX_RUNE_LEVEL, aggregateRunes, runeSellValue, upgradeCost } from '../game/runes';
import { runesOfMonster } from '../game/stats';
import type { RuneStat } from '../game/types';
import { playSfx } from '../audio/sfx';

function statValueText(stat: RuneStat, value: number): string {
  const isPct = PERCENT_STATS.includes(stat);
  return `+${isPct ? Number(value.toFixed(1)) : Math.round(value)}${isPct ? '%' : ''}`;
}

export function RuneDetailModal() {
  const id = useUi((s) => s.runeDetailId);
  const close = useUi((s) => s.closeRune);
  const toast = useUi((s) => s.toast);
  const openConfirm = useUi((s) => s.openConfirm);

  const runes = useGame((s) => s.runes);
  const monsters = useGame((s) => s.monsters);
  const gold = useGame((s) => s.resources.gold);

  const [pickerOpen, setPickerOpen] = useState(false);

  const rune = runes.find((r) => r.id === id);
  const owner = rune?.equippedBy ? monsters.find((m) => m.id === rune.equippedBy) : undefined;

  const ownerSetCount = useMemo(() => {
    if (!rune || !owner) return 0;
    const agg = aggregateRunes(runesOfMonster(owner, runes));
    return agg.setCounts[rune.setId] ?? 0;
  }, [rune, owner, runes]);

  const pickerRows = useMemo(() => {
    return monsters
      .map((m) => ({ m, sp: getSpecies(m.speciesId), power: monsterStats({ runes }, m).power }))
      .sort((a, b) => b.power - a.power);
  }, [monsters, runes]);

  if (!rune) return null;

  const set = RUNE_SETS[rune.setId];
  const isMax = rune.level >= MAX_RUNE_LEVEL;
  const nextCost = upgradeCost(rune);
  let maxCost = 0;
  for (let lv = rune.level; lv < MAX_RUNE_LEVEL; lv++) maxCost += upgradeCost({ grade: rune.grade, level: lv });
  const sellValue = runeSellValue(rune);

  const doUpgrade = (mode: 'one' | 'max') => {
    const out = useGame.getState().upgradeRune(rune.id, mode);
    if (!out) {
      playSfx('error');
      toast(isMax ? '符文已强化至 +15' : '金币不足，无法强化', 'error');
      return;
    }
    playSfx('upgrade');
    const rollText = out.rolls.length
      ? `（${out.rolls.map((r) => `${RUNE_STAT_LABEL[r.stat]}${r.isNew ? '新增' : '提升'} ${statValueText(r.stat, r.value)}`).join('、')}）`
      : '';
    toast(`强化成功 +${out.levelsGained} 级 → +${out.newLevel}${rollText}`, 'reward');
  };

  const doEquip = (monsterId: string) => {
    const m = monsters.find((x) => x.id === monsterId);
    if (!m) return;
    const ok = useGame.getState().equipRune(rune.id, monsterId);
    if (!ok) {
      playSfx('error');
      toast('装备失败', 'error');
      return;
    }
    playSfx('confirm');
    toast(`已将 ${set.name} 符文装备给 ${getSpecies(m.speciesId).name}`, 'success');
    setPickerOpen(false);
  };

  const doUnequip = () => {
    useGame.getState().unequipRune(rune.id);
    playSfx('cancel');
    toast('已卸下符文，放回背包', 'info');
  };

  const doSell = () => {
    openConfirm({
      title: '出售符文',
      message: `确定出售这枚 ${set.name}·${SLOT_NAMES[rune.slot]}（${rune.grade}★ +${rune.level}）吗？\n将获得 ${formatNum(sellValue)} 金币，操作不可撤销。`,
      confirmLabel: '出售',
      danger: true,
      onConfirm: () => {
        const g = useGame.getState().sellRune(rune.id);
        if (g > 0) {
          playSfx('coin');
          toast(`出售成功，获得金币 +${formatNum(g)}`, 'reward');
          close();
        } else {
          playSfx('error');
          toast('已装备的符文无法出售，请先卸下', 'error');
        }
      },
    });
  };

  return (
    <Modal
      title="符文详情"
      onClose={close}
      testId="rune-modal"
      footer={
        <>
          {owner ? (
            <Btn variant="ghost" grow size="sm" sfx={null} testId="rune-unequip" onClick={doUnequip}>
              <Icon name="down" size={14} /> 卸下
            </Btn>
          ) : (
            <Btn variant="red" grow size="sm" sfx="click" testId="rune-sell" onClick={doSell}>
              <Icon name="trash" size={14} /> 出售 +{formatNum(sellValue)}
            </Btn>
          )}
          <Btn variant="blue" grow size="sm" sfx="click" testId="rune-equip-toggle" onClick={() => setPickerOpen((v) => !v)}>
            <Icon name="swap" size={14} /> {pickerOpen ? '收起列表' : owner ? '更换主人' : '装备给…'}
          </Btn>
          <Btn grow size="sm" onClick={close}>
            关闭
          </Btn>
        </>
      }
    >
      {/* 头部 */}
      <div className="rune-detail-head mb8" style={runeVars(rune) as CSSProperties}>
        <div className="rune-icon">
          <Icon name={set.icon} size={34} />
        </div>
        <div className="grow">
          <div className="row gap6">
            <span className="fs16 bold" style={{ color: set.color }}>{set.name}</span>
            <span className="fs12 t-muted">· {SLOT_NAMES[rune.slot]}（{rune.slot}号位）</span>
          </div>
          <div className="row gap6 mt4">
            <Stars count={rune.grade} max={rune.grade} size="md" />
            <span className="fs11 t-muted">{rune.grade}★ 符文</span>
            <span className="rune-lv" style={{ fontSize: 10 }}>+{rune.level}</span>
          </div>
          <div className="fs11 t-muted mt4">
            {owner ? `装备于：${getSpecies(owner.speciesId).name} Lv.${owner.level}` : '当前在背包中（未装备）'}
          </div>
        </div>
      </div>

      {/* 属性 */}
      <div className="panel tight dark mb8">
        <div className="stat-line main">
          <span>主属性 · {RUNE_STAT_LABEL[rune.main.stat]}</span>
          <span className="sl-val">{statValueText(rune.main.stat, rune.main.value)}</span>
        </div>
        {rune.subs.length === 0 && <div className="fs11 t-dim" style={{ padding: '6px 2px' }}>暂无副属性，强化到 +3 时会出现第一条副属性。</div>}
        {rune.subs.map((s, i) => (
          <div key={`${s.stat}-${i}`} className="stat-line">
            <span className="t-muted">副属性 · {RUNE_STAT_LABEL[s.stat]}</span>
            <span className="sl-val t-cyan">{statValueText(s.stat, s.value)}</span>
          </div>
        ))}
      </div>

      {/* 套装效果 */}
      <div className="fs12 t-gold mb6">套装效果</div>
      <div className="panel tight dark mb8">
        <div className={`set-bonus-line ${ownerSetCount >= 2 ? 'active' : ''}`}>
          <span className="bold">2件：</span>
          {set.two.desc}
          {owner && <span className="fs10 t-dim">（当前 {ownerSetCount} 件）</span>}
        </div>
        {set.four && (
          <div className={`set-bonus-line ${ownerSetCount >= 4 ? 'active' : ''}`}>
            <span className="bold">4件：</span>
            {set.four.desc}
          </div>
        )}
        <div className="fs10 t-dim mt4">{set.lore}</div>
      </div>

      {/* 强化 */}
      <div className="fs12 t-gold mb6">强化</div>
      <div className="panel tight dark mb8">
        <div className="row between fs11 mb6">
          <span className="t-muted">当前等级 <span className="t-gold bold">+{rune.level}</span> / +{MAX_RUNE_LEVEL}</span>
          <span className="row gap4">
            <Icon name="gold" size={14} />
            <span className="t-gold">{formatNum(gold)}</span>
          </span>
        </div>
        {isMax ? (
          <div className="fs12 t-gold tc" style={{ padding: '4px 0' }}>已强化至最高等级 +15</div>
        ) : (
          <>
            <div className="kv">
              <span className="k">强化 +1 消耗</span>
              <span className="v">{formatNum(nextCost)} 金币</span>
            </div>
            <div className="kv">
              <span className="k">强化至满级（+{MAX_RUNE_LEVEL}）共需</span>
              <span className="v">{formatNum(maxCost)} 金币</span>
            </div>
            <div className="row gap6 mt6">
              <Btn grow size="sm" sfx={null} disabled={gold < nextCost} testId="rune-upgrade-one" onClick={() => doUpgrade('one')}>
                强化 +1（{formatNum(nextCost)}）
              </Btn>
              <Btn variant="secondary" grow size="sm" sfx={null} disabled={gold < nextCost} testId="rune-upgrade-max" onClick={() => doUpgrade('max')}>
                强化至满级
              </Btn>
            </div>
            <div className="fs10 t-dim mt6" style={{ lineHeight: 1.5 }}>
              每 +3 级（+3/+6/+9/+12/+15）会随机新增或提升一条副属性；主属性随等级成长。金币不足时会尽量强化到可负担的等级。
            </div>
          </>
        )}
      </div>

      {/* 装备列表 */}
      {pickerOpen && (
        <>
          <div className="fs12 t-gold mb6">{owner ? '更换装备对象' : '选择装备的灵兽'}</div>
          <div className="picker-list">
            {pickerRows.map(({ m, sp, power }) => {
              const isOwner = rune.equippedBy === m.id;
              const currentId = m.runes[rune.slot];
              const current = currentId ? runes.find((r) => r.id === currentId) : undefined;
              return (
                <div key={m.id} className={`picker-row ${isOwner ? 'selected' : ''}`} data-testid={`rune-equip-to-${m.id}`}>
                  <Sprite speciesId={m.speciesId} scale={4} size={38} />
                  <ElementBadge element={sp.element} size="sm" />
                  <div className="grow">
                    <div className="row gap4">
                      <span className="fs13">{sp.name}</span>
                      <span className="fs10 t-muted">Lv.{m.level}</span>
                      <span className="fs10 t-gold">战力 {formatNum(power)}</span>
                    </div>
                    <div className="fs10 t-muted">
                      {SLOT_NAMES[rune.slot]}槽：{current ? `${RUNE_SETS[current.setId].name} +${current.level}（将被替换）` : '空'}
                    </div>
                  </div>
                  {isOwner ? (
                    <Tag color="gold">已装备</Tag>
                  ) : (
                    <Btn size="xs" sfx={null} testId={`rune-equip-btn-${m.id}`} onClick={() => doEquip(m.id)}>
                      装备
                    </Btn>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </Modal>
  );
}
