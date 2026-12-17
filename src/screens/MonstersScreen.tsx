import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { Btn, Icon, Sprite, Stars, elementVars, ElementBadge } from '../components/ui';
import { MonsterCard } from '../components/MonsterCard';
import { useGame, monsterStats, teamMonsters, teamPower } from '../game/store';
import { useUi } from '../game/uiStore';
import { getSpecies } from '../data/species';
import { ELEMENTS, ELEMENT_ORDER, formatNum } from '../game/constants';
import type { Element } from '../game/types';
import { playSfx } from '../audio/sfx';

type FilterKey = 'all' | 'team' | 'fodder' | 'locked';
type SortKey = 'power' | 'star' | 'level';

export function MonstersScreen() {
  const monsters = useGame((s) => s.monsters);
  const team = useGame((s) => s.team);
  const runes = useGame((s) => s.runes);
  const openMonster = useUi((s) => s.openMonster);
  const openTeamModal = useUi((s) => s.openTeamModal);
  const toast = useUi((s) => s.toast);

  const [filter, setFilter] = useState<FilterKey>('all');
  const [element, setElement] = useState<Element | 'all'>('all');
  const [sort, setSort] = useState<SortKey>('power');

  const teamList = useMemo(() => teamMonsters({ monsters, team }), [monsters, team]);
  const power = useMemo(() => teamPower({ monsters, team, runes }), [monsters, team, runes]);

  const list = useMemo(() => {
    const rows = monsters.map((m) => ({
      m,
      sp: getSpecies(m.speciesId),
      power: monsterStats({ runes }, m).power,
      inTeam: team.includes(m.id),
    }));
    const filtered = rows.filter((r) => {
      if (filter === 'team' && !r.inTeam) return false;
      if (filter === 'fodder' && !(r.sp.isFodder && !r.inTeam)) return false;
      if (filter === 'locked' && !r.m.locked) return false;
      if (element !== 'all' && r.sp.element !== element) return false;
      return true;
    });
    filtered.sort((a, b) => {
      if (sort === 'power') return b.power - a.power;
      if (sort === 'star') return b.m.star - a.m.star || b.m.level - a.m.level || b.power - a.power;
      return b.m.level - a.m.level || b.m.star - a.m.star || b.power - a.power;
    });
    return filtered;
  }, [monsters, runes, team, filter, element, sort]);

  const counts = useMemo(() => {
    const fodder = monsters.filter((m) => getSpecies(m.speciesId).isFodder && !team.includes(m.id)).length;
    const locked = monsters.filter((m) => m.locked).length;
    return { all: monsters.length, team: teamList.length, fodder, locked };
  }, [monsters, team, teamList]);

  return (
    <div>
      {/* 队伍概览 */}
      <div className="panel tight mb8">
        <div className="row between mb6">
          <div className="row gap6">
            <Icon name="paw" size={16} />
            <span className="fs13 t-gold">出战队伍</span>
            <span className="fs11 t-muted">战力 <span className="t-gold bold">{formatNum(power)}</span></span>
          </div>
          <Btn size="xs" variant="secondary" sfx="confirm" onClick={() => { openTeamModal(); }} testId="open-team-modal">
            编队
          </Btn>
        </div>
        <div className="team-strip">
          {[0, 1, 2, 3].map((i) => {
            const m = teamList[i];
            if (!m) {
              return (
                <div key={`e${i}`} className="team-slot empty" onClick={() => { playSfx('click'); openTeamModal(); }}>
                  <Icon name="plus" size={18} />
                  <span className="fs10">空缺</span>
                </div>
              );
            }
            const sp = getSpecies(m.speciesId);
            return (
              <div
                key={m.id}
                className="team-slot"
                style={elementVars(sp.element) as CSSProperties}
                onClick={() => { playSfx('click'); openMonster(m.id); }}
              >
                <div className="ts-lv">Lv.{m.level}</div>
                <Sprite speciesId={m.speciesId} scale={4} />
                <div className="ts-name">{sp.name}</div>
                <Stars count={m.star} max={6} size="sm" />
              </div>
            );
          })}
        </div>
        <div className="row gap6 mt8">
          <Btn
            size="sm"
            variant="secondary"
            grow
            onClick={() => {
              useGame.getState().recommendTeam();
              playSfx('confirm');
              toast('已按战力自动编队', 'success');
            }}
          >
            <Icon name="star" size={14} /> 推荐编队
          </Btn>
          <Btn
            size="sm"
            variant="ghost"
            grow
            onClick={() => {
              useGame.getState().autoTeamFodder();
              playSfx('confirm');
              toast('已安排最强灵兽带 3 只狗粮出战', 'success');
            }}
          >
            <Icon name="paw" size={14} /> 狗粮队
          </Btn>
        </div>
      </div>

      {/* 筛选 */}
      <div className="chip-row mb6">
        {(
          [
            ['all', `全部 ${counts.all}`],
            ['team', `出战 ${counts.team}`],
            ['fodder', `素材 ${counts.fodder}`],
            ['locked', `锁定 ${counts.locked}`],
          ] as [FilterKey, string][]
        ).map(([k, label]) => (
          <button key={k} type="button" className={`chip ${filter === k ? 'active' : ''}`} onClick={() => { playSfx('click'); setFilter(k); }}>
            {label}
          </button>
        ))}
      </div>
      <div className="row gap6 mb8">
        <div className="chip-row grow">
          <button type="button" className={`chip ${element === 'all' ? 'active' : ''}`} onClick={() => { playSfx('click'); setElement('all'); }}>
            全属性
          </button>
          {ELEMENT_ORDER.map((el) => (
            <button
              key={el}
              type="button"
              className={`chip ${element === el ? 'active' : ''}`}
              style={element === el ? { background: ELEMENTS[el].color, color: '#120e2c' } : { color: ELEMENTS[el].color }}
              onClick={() => { playSfx('click'); setElement(el); }}
            >
              {ELEMENTS[el].name}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="chip"
          style={{ flexShrink: 0 }}
          onClick={() => {
            playSfx('click');
            setSort(sort === 'power' ? 'star' : sort === 'star' ? 'level' : 'power');
          }}
        >
          排序：{sort === 'power' ? '战力' : sort === 'star' ? '星级' : '等级'}
        </button>
      </div>

      {/* 列表 */}
      {list.length === 0 ? (
        <div className="panel empty">没有符合条件的灵兽</div>
      ) : (
        <div className="monster-grid">
          {list.map(({ m, inTeam }) => (
            <MonsterCard
              key={m.id}
              monster={m}
              inTeam={inTeam}
              onClick={(mm) => {
                playSfx('click');
                openMonster(mm.id);
              }}
            />
          ))}
        </div>
      )}

      <div className="panel tight mt10">
        <div className="row gap6 fs11 t-muted" style={{ lineHeight: 1.5 }}>
          <ElementBadge element="fire" size="sm" />
          <span>小提示：2★ 灵兽是最常用的升星素材（狗粮）。让 3 只狗粮随队出战可同时获得经验，满级后即可作为同星级素材使用。</span>
        </div>
      </div>
    </div>
  );
}
