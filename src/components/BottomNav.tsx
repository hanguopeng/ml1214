import { useMemo } from 'react';
import { Icon } from './ui';
import { useUi, type Tab } from '../game/uiStore';
import { useGame, missionViews } from '../game/store';
import { playSfx } from '../audio/sfxBridge';

const TABS: { id: Tab; label: string; icon: 'home' | 'sword' | 'paw' | 'star' | 'rune' }[] = [
  { id: 'home', label: '主页', icon: 'home' },
  { id: 'adventure', label: '冒险', icon: 'sword' },
  { id: 'monsters', label: '灵兽', icon: 'paw' },
  { id: 'summon', label: '召唤', icon: 'star' },
  { id: 'runes', label: '符文', icon: 'rune' },
];

export function BottomNav() {
  const tab = useUi((s) => s.tab);
  const setTab = useUi((s) => s.setTab);
  const stats = useGame((s) => s.stats);
  const missionsClaimed = useGame((s) => s.missionsClaimed);
  const claimable = useMemo(
    () => missionViews({ stats, missionsClaimed }).some((m) => m.complete && !m.claimed),
    [stats, missionsClaimed]
  );

  return (
    <nav className="bottom-nav">
      {TABS.map((t) => (
        <button
          key={t.id}
          type="button"
          className={`nav-item ${tab === t.id ? 'active' : ''}`}
          data-testid={`nav-${t.id}`}
          onClick={() => {
            playSfx('click');
            setTab(t.id);
          }}
        >
          <Icon name={t.icon} scale={2} size={26} />
          <span>{t.label}</span>
          {t.id === 'home' && claimable && <span className="dot" />}
        </button>
      ))}
    </nav>
  );
}
