import type { CSSProperties } from 'react';
import { Icon, Stars, withAlpha } from './ui';
import { RUNE_SETS, RUNE_STAT_LABEL, PERCENT_STATS, SLOT_NAMES } from '../data/runes';
import { runeIsLocked, runeReforgeCount } from '../game/runes';
import type { Rune } from '../game/types';

export function runeMainShort(rune: Rune): string {
  const stat = rune.main.stat;
  const isPct = PERCENT_STATS.includes(stat);
  const v = isPct ? Number(rune.main.value.toFixed(1)) : Math.round(rune.main.value);
  return `${RUNE_STAT_LABEL[stat]} +${v}${isPct ? '%' : ''}`;
}

export function runeVars(rune: Rune): CSSProperties {
  const set = RUNE_SETS[rune.setId];
  return {
    ['--rc' as string]: set.color,
    ['--rc-soft' as string]: withAlpha(set.color, 0.32),
  } as CSSProperties;
}

interface RuneCardProps {
  rune: Rune;
  onClick?: (r: Rune) => void;
  dim?: boolean;
}

export function RuneCard({ rune, onClick, dim }: RuneCardProps) {
  const set = RUNE_SETS[rune.setId];
  const locked = runeIsLocked(rune);
  const reforgeCount = runeReforgeCount(rune);
  const cls = [
    'rune-card',
    rune.equippedBy ? 'equipped' : '',
    dim ? 'locked' : '',
    locked ? 'is-locked' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div
      className={cls}
      style={runeVars(rune)}
      onClick={() => onClick?.(rune)}
      data-testid={`rune-card-${rune.id}`}
    >
      {(locked || reforgeCount > 0) && (
        <span className="rune-marks">
          {locked && (
            <span className="rune-lock-mark" title="已锁定：不可出售 / 分解">
              锁
            </span>
          )}
          {reforgeCount > 0 && (
            <span className="rune-reforge-mark" title={`已重铸 ${reforgeCount} 次`}>
              铸{reforgeCount}
            </span>
          )}
        </span>
      )}
      <div className="rune-icon">
        <Icon name={set.icon} scale={2} size={26} />
      </div>
      <div className="rune-set-name">
        {set.name}·{SLOT_NAMES[rune.slot]}
      </div>
      <div className="rune-main">{runeMainShort(rune)}</div>
      <div className="row gap4">
        <Stars count={rune.grade} max={rune.grade} size="sm" />
        <span className="rune-lv">+{rune.level}</span>
      </div>
    </div>
  );
}
