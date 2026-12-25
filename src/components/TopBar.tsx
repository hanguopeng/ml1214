import { useEffect, useMemo, useState } from 'react';
import { Icon, Bar } from './ui';
import { useGame, missionViews } from '../game/store';
import { useUi } from '../game/uiStore';
import { STAMINA_REGEN_MS, formatDuration, formatNum } from '../game/constants';
import { computeStaminaRegen, msToNextStamina, playerExpProgress, staminaDisplay } from '../game/progression';
import { playSfx } from '../audio/sfxBridge';

export function TopBar() {
  const player = useGame((s) => s.player);
  const resources = useGame((s) => s.resources);
  const staminaTs = useGame((s) => s.staminaTs);
  const stats = useGame((s) => s.stats);
  const missionsClaimed = useGame((s) => s.missionsClaimed);
  const setMissionsOpen = useUi((s) => s.setMissionsOpen);
  const setShopOpen = useUi((s) => s.setShopOpen);
  const setSettingsOpen = useUi((s) => s.setSettingsOpen);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const exp = useMemo(() => playerExpProgress(player.level, player.exp), [player.level, player.exp]);
  const regen = useMemo(
    () => computeStaminaRegen(resources.stamina, player.level, staminaTs, now, STAMINA_REGEN_MS),
    [resources.stamina, player.level, staminaTs, now]
  );
  const nextMs = msToNextStamina(regen.stamina, player.level, regen.ts, now, STAMINA_REGEN_MS);
  const claimable = useMemo(
    () => missionViews({ stats, missionsClaimed }).filter((m) => m.complete && !m.claimed).length,
    [stats, missionsClaimed]
  );

  return (
    <header className="topbar">
      <div className="row gap8">
        <div className="player-chip grow">
          <div className="avatar">
            <Icon name="crown" scale={2} size={22} />
          </div>
          <div className="grow">
            <div className="player-name ellipsis">
              {player.name}
              <span className="lv-chip">Lv.{player.level}</span>
            </div>
            <Bar
              className="exp-bar"
              kind="exp"
              thin
              value={exp.isMax ? 1 : player.exp}
              max={exp.isMax ? 1 : exp.need}
              label={exp.isMax ? '已满级' : `EXP ${player.exp}/${exp.need}`}
            />
          </div>
        </div>
        <button type="button" className="icon-btn" title="任务" onClick={() => { playSfx('click'); setMissionsOpen(true); }}>
          <Icon name="book" size={18} />
          {claimable > 0 && <span className="dot" />}
        </button>
        <button type="button" className="icon-btn" title="商店" onClick={() => { playSfx('click'); setShopOpen(true); }}>
          <Icon name="gift" size={18} />
        </button>
        <button type="button" className="icon-btn" title="设置" onClick={() => { playSfx('click'); setSettingsOpen(true); }}>
          <Icon name="gear" size={18} />
        </button>
      </div>
      <div className="res-row">
        <button type="button" className="res stamina" title="体力：每 60 秒恢复 1 点" onClick={() => { playSfx('click'); setShopOpen(true); }}>
          <Icon name="stamina" size={16} />
          <span className="res-val">{staminaDisplay(Math.max(resources.stamina, regen.stamina), player.level).text}</span>
          <span className="res-timer">{staminaDisplay(Math.max(resources.stamina, regen.stamina), player.level).full ? 'MAX' : formatDuration(nextMs)}</span>
          <span className="res-add">
            <Icon name="plus" size={10} />
          </span>
        </button>
        <div className="res gem" title="钻石">
          <Icon name="gem" size={16} />
          <span className="res-val">{formatNum(resources.gems)}</span>
        </div>
        <div className="res scroll" title="星界召唤卷">
          <Icon name="scroll" size={16} />
          <span className="res-val">{formatNum(resources.scrolls)}</span>
        </div>
        <div className="res gold" title="金币">
          <Icon name="gold" size={16} />
          <span className="res-val">{formatNum(resources.gold)}</span>
        </div>
      </div>
    </header>
  );
}
