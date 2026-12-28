import { Icon, Sprite, Stars, Tag, withAlpha } from './ui';
import { RuneCard } from './RuneCard';
import { getSpecies } from '../data/species';
import { RUNE_SETS } from '../data/runes';
import { formatNum, POTION_META } from '../game/constants';
import type { RewardSummary } from '../game/types';

interface RewardListProps {
  summary: RewardSummary;
  hideRunes?: boolean;
}

export function RewardList({ summary, hideRunes }: RewardListProps) {
  const items: { icon: 'gold' | 'gem' | 'scroll' | 'potion' | 'paw' | 'up' | 'star' | 'rune'; label: string; value: string; color?: string }[] = [];
  if (summary.gold > 0) items.push({ icon: 'gold', label: '金币', value: `+${formatNum(summary.gold)}` });
  if (summary.gems > 0) items.push({ icon: 'gem', label: '钻石', value: `+${summary.gems}` });
  if (summary.scrolls > 0) items.push({ icon: 'scroll', label: '召唤卷', value: `+${summary.scrolls}` });
  if (summary.runeDust > 0) items.push({ icon: 'rune', label: '符文粉尘', value: `+${summary.runeDust}` });
  if (summary.contractStones > 0) items.push({ icon: 'star', label: '契约石', value: `+${summary.contractStones}` });
  if (summary.potionSmall > 0) items.push({ icon: 'potion', label: POTION_META.small.name, value: `+${summary.potionSmall}` });
  if (summary.potionMedium > 0) items.push({ icon: 'potion', label: POTION_META.medium.name, value: `+${summary.potionMedium}` });
  if (summary.potionLarge > 0) items.push({ icon: 'potion', label: POTION_META.large.name, value: `+${summary.potionLarge}` });
  if (summary.unitExp > 0) items.push({ icon: 'paw', label: '上阵灵兽经验', value: `+${summary.unitExp}` });
  if (summary.playerExp > 0) items.push({ icon: 'up', label: '星契师经验', value: `+${summary.playerExp}` });
  if (summary.playerLevelUps > 0) items.push({ icon: 'star', label: '星契师升级', value: `+${summary.playerLevelUps} 级` });

  const hasLevelUps = summary.levelUps.length > 0;
  const hasFodders = summary.fodders.length > 0;
  const hasRunes = !hideRunes && summary.runes.length > 0;

  return (
    <div>
      {summary.firstClear && (
        <div className="row gap6 mb8">
          <Tag color="gold">首次通关</Tag>
          <span className="fs11 t-muted">已包含首通额外奖励</span>
        </div>
      )}

      <div className="reward-grid">
        {items.map((it) => (
          <div key={it.label} className="reward-item">
            <Icon name={it.icon} size={16} />
            <span className="rw-label">{it.label}</span>
            <span className="rw-val">{it.value}</span>
          </div>
        ))}
      </div>

      {hasLevelUps && (
        <>
          <div className="section-head" style={{ marginTop: 10 }}>
            <span>灵兽升级</span>
          </div>
          <div className="col gap4">
            {summary.levelUps.map((lu, i) => {
              const sp = getSpecies(lu.speciesId);
              return (
                <div key={`${lu.monsterId}-${i}`} className="reward-item">
                  <Icon name="up" size={14} />
                  <span className="rw-label">
                    {sp.name} Lv.{lu.from} → Lv.{lu.to}
                  </span>
                  <span className="rw-val t-green">+{lu.to - lu.from} 级</span>
                </div>
              );
            })}
          </div>
        </>
      )}

      {hasFodders && (
        <>
          <div className="section-head" style={{ marginTop: 10 }}>
            <span>获得灵兽</span>
          </div>
          <div className="row wrap gap6">
            {summary.fodders.map((f, i) => {
              const sp = getSpecies(f.speciesId);
              return (
                <div key={`${f.monsterId}-${i}`} className="enemy-chip" style={{ padding: '2px 6px 2px 2px' }}>
                  <Sprite speciesId={f.speciesId} scale={3} size={26} />
                  <span>{sp.name}</span>
                  <Stars count={f.star ?? 2} max={f.star ?? 2} size="sm" />
                </div>
              );
            })}
          </div>
        </>
      )}

      {hasRunes && (
        <>
          <div className="section-head" style={{ marginTop: 10 }}>
            <span>获得符文（{summary.runes.length}）</span>
          </div>
          <div className="rune-grid">
            {summary.runes.map((r) => (
              <div key={r.id} style={{ pointerEvents: 'none' }}>
                <RuneCard rune={r} />
              </div>
            ))}
          </div>
        </>
      )}

      {hasRunes && summary.runes.some((r) => r.grade >= 5) && (
        <div className="fs11 t-gold mt6">
          稀有符文：{summary.runes.filter((r) => r.grade >= 5).map((r) => `${RUNE_SETS[r.setId].name}${r.grade}★`).join('、')}
        </div>
      )}
    </div>
  );
}

/** 极简奖励摘要（用于扫荡/小弹窗） */
export function RewardLine({ summary }: { summary: RewardSummary }) {
  const chips: { label: string; color: string }[] = [];
  if (summary.gold > 0) chips.push({ label: `金币 +${formatNum(summary.gold)}`, color: '#ffcf5c' });
  if (summary.gems > 0) chips.push({ label: `钻石 +${summary.gems}`, color: '#ff7aa8' });
  if (summary.scrolls > 0) chips.push({ label: `召唤卷 +${summary.scrolls}`, color: '#ffe08a' });
  if (summary.runeDust > 0) chips.push({ label: `符文粉尘 +${summary.runeDust}`, color: '#b79bff' });
  if (summary.contractStones > 0) chips.push({ label: `契约石 +${summary.contractStones}`, color: '#ffd75e' });
  return (
    <div className="row wrap gap4">
      {chips.map((c) => (
        <span key={c.label} className="tag" style={{ background: withAlpha(c.color, 0.18), color: c.color }}>
          {c.label}
        </span>
      ))}
    </div>
  );
}
