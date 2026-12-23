import { useMemo } from 'react';
import type { CSSProperties } from 'react';
import { Btn, ElementBadge, Icon, Modal, Sprite, Stars, Tag, elementVars } from '../components/ui';
import { useGame } from '../game/store';
import { useUi } from '../game/uiStore';
import { getSpecies } from '../data/species';
import { loreOf } from '../data/lore';
import { GACHA_COST, GACHA_RATES } from '../game/constants';
import { playSfx } from '../audio/sfx';

export function GachaModal() {
  const results = useUi((s) => s.gachaResults);
  const setResults = useUi((s) => s.setGachaResults);
  const toast = useUi((s) => s.toast);
  const resources = useGame((s) => s.resources);

  const newCount = useMemo(() => (results ? results.filter((r) => r.isNew).length : 0), [results]);

  if (!results || results.length === 0) return null;

  const count = results.length === 1 ? 1 : 10;
  const best = results.reduce((m, r) => Math.max(m, r.rarity), 0);
  const canAgain =
    count === 1
      ? resources.scrolls >= GACHA_COST.singleScrolls || resources.gems >= GACHA_COST.singleGems
      : resources.scrolls >= GACHA_COST.tenScrolls || resources.gems >= GACHA_COST.tenGems;

  const again = () => {
    const next = useGame.getState().summon(count);
    if (!next) {
      toast('召唤卷与钻石不足', 'error');
      playSfx('error');
      return;
    }
    const b = next.reduce((m, r) => Math.max(m, r.rarity), 0);
    playSfx(b >= 5 ? 'summon' : 'gacha');
    setResults(next);
  };

  const close = () => {
    setResults(null);
  };

  return (
    <Modal
      title={`召唤结果 · ${count === 1 ? '单抽' : '十连'}`}
      center
      testId="gacha-modal"
      headExtra={
        best >= 5 ? (
          <Tag color="gold">5★ 降临！</Tag>
        ) : best >= 4 ? (
          <Tag color="purple">4★ 以上</Tag>
        ) : (
          <Tag color="dark">继续加油</Tag>
        )
      }
      footer={
        <>
          <Btn variant="ghost" grow onClick={close} testId="gacha-close">
            确定
          </Btn>
          <Btn grow sfx={null} disabled={!canAgain} onClick={again} testId="gacha-again">
            <Icon name="star" size={15} /> 再来一次
          </Btn>
        </>
      }
    >
      <div className="fs11 t-muted tc mb8">
        {count === 10 ? '十连召唤至少 1 只 4★ 以上' : '单次召唤'}
        {newCount > 0 ? ` · 新发现 ${newCount} 只灵兽！` : ' · 全部为已发现的灵兽，可用于升星'}
      </div>
      <div className={`gacha-grid ${count === 1 ? 'single' : ''}`} data-testid="gacha-grid">
        {results.map((r, i) => {
          const sp = getSpecies(r.speciesId);
          return (
            <div
              key={`${r.monsterId}-${i}`}
              className={`gacha-card r${r.rarity}`}
              style={{ ...elementVars(sp.element, 0.6), animationDelay: `${i * 0.07}s` } as CSSProperties}
              data-testid={`gacha-card-${i}`}
              data-rarity={r.rarity}
            >
              {r.isNew && <span className="gc-new">NEW</span>}
              <Sprite speciesId={r.speciesId} scale={4} />
              <div className="gc-name">{sp.name}</div>
              <div className="gc-stars">
                <Stars count={r.rarity} max={r.rarity} size="sm" />
              </div>
              {count === 1 && (
                <div className="row gap4 mt6">
                  <ElementBadge element={sp.element} size="sm" />
                  <span className="fs11 t-muted">{sp.leader?.desc ?? loreOf(sp.id).slice(0, 18)}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="panel tight dark mt10">
        <div className="fs11 t-muted" style={{ lineHeight: 1.6 }}>
          {best >= 5
            ? '恭喜获得 5★ 灵兽！5★ 灵兽拥有 3 个技能与强力队长技，是队伍的核心。'
            : best >= 4
              ? '4★ 灵兽是中期主力，升到 5★ 后可解锁更高等级上限。'
              : '重复的低星灵兽可作为升星素材（狗粮），记得先让它们随队出战升到满级。'}
        </div>
        <div className="row wrap gap4 mt6">
          {GACHA_RATES.map((r) => (
            <span key={r.rarity} className="fs10 t-dim">{r.rarity}★ {Math.round(r.rate * 100)}%</span>
          ))}
        </div>
      </div>
    </Modal>
  );
}
