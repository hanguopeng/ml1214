import { useMemo, useState } from 'react';
import { Btn, Icon, SectionHead, Tag } from '../components/ui';
import { RuneCard } from '../components/RuneCard';
import { useGame } from '../game/store';
import { useUi } from '../game/uiStore';
import { RUNE_SETS, RUNE_SET_ORDER } from '../data/runes';
import { formatNum } from '../game/constants';
import { runeSellValue } from '../game/runes';
import type { RuneSetId } from '../game/types';
import { playSfx } from '../audio/sfx';

type FilterKey = 'all' | 'bag' | 'equipped';

export function RunesScreen() {
  const runes = useGame((s) => s.runes);
  const openRune = useUi((s) => s.openRune);
  const toast = useUi((s) => s.toast);
  const openConfirm = useUi((s) => s.openConfirm);

  const [filter, setFilter] = useState<FilterKey>('all');
  const [setFilterId, setSetFilterId] = useState<RuneSetId | 'all'>('all');

  const summary = useMemo(() => {
    const equipped = runes.filter((r) => r.equippedBy).length;
    const junk = runes.filter((r) => !r.equippedBy && r.grade <= 2);
    const junkGold = junk.reduce((s, r) => s + runeSellValue(r), 0);
    return { total: runes.length, equipped, bag: runes.length - equipped, junkCount: junk.length, junkGold };
  }, [runes]);

  const list = useMemo(() => {
    const rows = runes.filter((r) => {
      if (filter === 'bag' && r.equippedBy) return false;
      if (filter === 'equipped' && !r.equippedBy) return false;
      if (setFilterId !== 'all' && r.setId !== setFilterId) return false;
      return true;
    });
    return rows.sort((a, b) => b.grade - a.grade || b.level - a.level || a.slot - b.slot || a.id.localeCompare(b.id));
  }, [runes, filter, setFilterId]);

  const handleCleanup = () => {
    if (summary.junkCount === 0) {
      toast('没有可出售的低星符文（仅出售未装备的 1~2★）', 'info');
      return;
    }
    playSfx('click');
    openConfirm({
      title: '整理符文背包',
      message: `将出售全部未装备的 1~2★ 符文，共 ${summary.junkCount} 枚，预计获得 ${formatNum(summary.junkGold)} 金币。\n3★ 及以上符文与已装备符文不受影响。`,
      confirmLabel: '出售',
      onConfirm: () => {
        const res = useGame.getState().cleanupRunes();
        if (res.count > 0) {
          playSfx('coin');
          toast(`已出售 ${res.count} 枚符文，获得金币 +${formatNum(res.gold)}`, 'reward');
        } else {
          toast('没有可出售的符文', 'info');
        }
      },
    });
  };

  return (
    <div>
      <div className="panel tight mb8">
        <div className="row between mb6">
          <div className="row gap6">
            <Icon name="rune" size={18} />
            <span className="fs14 t-gold">符文背包</span>
          </div>
          <Btn size="xs" variant="ghost" sfx="click" testId="rune-cleanup" onClick={handleCleanup}>
            <Icon name="trash" size={12} /> 整理（出售≤2★）
          </Btn>
        </div>
        <div className="sweep-stat" style={{ marginBottom: 6 }}>
          <div>
            <div className="ss-v">{summary.total}</div>
            <div className="ss-k">符文总数</div>
          </div>
          <div>
            <div className="ss-v t-green">{summary.equipped}</div>
            <div className="ss-k">已装备</div>
          </div>
          <div>
            <div className="ss-v t-cyan">{summary.bag}</div>
            <div className="ss-k">背包闲置</div>
          </div>
        </div>
        <div className="fs11 t-muted" style={{ lineHeight: 1.5 }}>
          符文分 1~6 星、可强化至 +15。每 +3 级会随机提升一条副属性或新增副属性。凑齐 2 件 / 4 件同名套装可激活套装效果。
        </div>
      </div>

      <div className="chip-row mb6">
        {(
          [
            ['all', `全部 ${summary.total}`],
            ['bag', `闲置 ${summary.bag}`],
            ['equipped', `已装备 ${summary.equipped}`],
          ] as [FilterKey, string][]
        ).map(([k, label]) => (
          <button key={k} type="button" className={`chip ${filter === k ? 'active' : ''}`} onClick={() => { playSfx('click'); setFilter(k); }}>
            {label}
          </button>
        ))}
      </div>

      <div className="chip-row mb8">
        <button
          type="button"
          className={`chip ${setFilterId === 'all' ? 'active' : ''}`}
          onClick={() => { playSfx('click'); setSetFilterId('all'); }}
        >
          全部套装
        </button>
        {RUNE_SET_ORDER.map((sid) => {
          const set = RUNE_SETS[sid];
          const active = setFilterId === sid;
          return (
            <button
              key={sid}
              type="button"
              className={`chip ${active ? 'active' : ''}`}
              style={active ? { background: set.color, color: '#120e2c' } : { color: set.color }}
              onClick={() => { playSfx('click'); setSetFilterId(sid); }}
            >
              <span className="row gap2">
                <Icon name={set.icon} size={13} />
                {set.name}
              </span>
            </button>
          );
        })}
      </div>

      {list.length === 0 ? (
        <div className="panel empty">
          {runes.length === 0 ? '还没有符文，去「冒险 → 符文秘境」刷取吧！' : '没有符合条件的符文'}
        </div>
      ) : (
        <div className="rune-grid">
          {list.map((r) => (
            <RuneCard
              key={r.id}
              rune={r}
              onClick={(rr) => {
                playSfx('click');
                openRune(rr.id);
              }}
            />
          ))}
        </div>
      )}

      <SectionHead title="套装图鉴" />
      <div className="col gap4">
        {RUNE_SET_ORDER.map((sid) => {
          const set = RUNE_SETS[sid];
          return (
            <div key={sid} className="panel tight" style={{ padding: '6px 8px' }}>
              <div className="row gap6">
                <div className="rune-icon" style={{ width: 28, height: 28, background: 'rgba(0,0,0,.25)' }}>
                  <Icon name={set.icon} size={18} />
                </div>
                <span className="fs13 bold" style={{ color: set.color }}>{set.name}</span>
                <span className="fs11 t-muted grow">{set.lore}</span>
              </div>
              <div className="fs11 t-muted mt4" style={{ lineHeight: 1.5 }}>
                <span className="t-cyan">2件：</span>{set.two.desc}
                {set.four && (
                  <>
                    <br />
                    <span className="t-gold">4件：</span>{set.four.desc}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="tc mt8">
        <Tag color="dark">通关 1-4 后开启符文秘境，掉落各套装符文</Tag>
      </div>
    </div>
  );
}
