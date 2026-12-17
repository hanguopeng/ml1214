import type { CSSProperties } from 'react';
import { ElementBadge, Icon, Sprite, Stars, elementVars } from './ui';
import { getSpecies } from '../data/species';
import { useGame, monsterStats } from '../game/store';
import type { Monster } from '../game/types';
import { formatNum } from '../game/constants';

interface MonsterCardProps {
  monster: Monster;
  onClick?: (m: Monster) => void;
  inTeam?: boolean;
  selected?: boolean;
  dimmed?: boolean;
  showFlag?: boolean;
}

export function MonsterCard({ monster, onClick, inTeam, selected, dimmed, showFlag = true }: MonsterCardProps) {
  const runes = useGame((s) => s.runes);
  const sp = getSpecies(monster.speciesId);
  const stats = monsterStats({ runes }, monster);
  const cls = ['mcard', inTeam ? 'in-team' : '', selected ? 'selected' : '', dimmed ? 'dimmed' : ''].filter(Boolean).join(' ');
  return (
    <div
      className={cls}
      style={elementVars(sp.element) as CSSProperties}
      onClick={() => onClick?.(monster)}
      title={`${sp.name} · 战力 ${formatNum(stats.power)}`}
      data-testid={`monster-card-${monster.id}`}
    >
      <div className="mcard-art">
        <Sprite speciesId={monster.speciesId} scale={4} />
      </div>
      <div className="mcard-lv">Lv.{monster.level}</div>
      <div className="mcard-el">
        <ElementBadge element={sp.element} size="sm" />
      </div>
      {monster.locked && (
        <div className="mcard-lock">
          <Icon name="lock" size={12} />
        </div>
      )}
      <div className="mcard-name">{sp.name}</div>
      <div className="mcard-stars">
        <Stars count={monster.star} max={6} size="sm" />
      </div>
      {showFlag && inTeam && <div className="mcard-flag">出战</div>}
      {showFlag && !inTeam && sp.isFodder && <div className="mcard-flag fodder">素材</div>}
    </div>
  );
}
