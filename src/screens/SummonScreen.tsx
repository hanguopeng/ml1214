import { useMemo } from 'react';
import type { CSSProperties } from 'react';
import { Btn, Icon, SectionHead, Sprite, Stars, Tag, withAlpha } from '../components/ui';
import { useGame } from '../game/store';
import { useUi } from '../game/uiStore';
import { SUMMON_POOL, SPECIES_LIST, speciesByRarity } from '../data/species';
import { loreOf } from '../data/lore';
import { ELEMENTS, GACHA_COST, GACHA_PITY, GACHA_RATES, formatNum } from '../game/constants';
import { playSfx } from '../audio/sfx';

const RARITY_COLOR: Record<number, string> = { 5: '#ffcf5c', 4: '#b07cff', 3: '#5ab8ff', 2: '#8fa0c8' };

export function SummonScreen() {
  const resources = useGame((s) => s.resources);
  const pity = useGame((s) => s.summonPity);
  const stats = useGame((s) => s.stats);
  const setGachaResults = useUi((s) => s.setGachaResults);
  const openSpeciesInfo = useUi((s) => s.openSpeciesInfo);
  const toast = useUi((s) => s.toast);

  const canSingle = resources.scrolls >= GACHA_COST.singleScrolls || resources.gems >= GACHA_COST.singleGems;
  const canTen = resources.scrolls >= GACHA_COST.tenScrolls || resources.gems >= GACHA_COST.tenGems;
  const singleUseScroll = resources.scrolls >= GACHA_COST.singleScrolls;
  const tenUseScroll = resources.scrolls >= GACHA_COST.tenScrolls;

  const fiveStars = useMemo(() => speciesByRarity(5), []);
  const fourStars = useMemo(() => speciesByRarity(4), []);

  // 卡池数量按数据表动态统计（按基础星级区分，2★ 狗粮也计入卡池）
  const poolCount = (rarity: number) => SUMMON_POOL[rarity]?.length ?? 0;
  const poolTotal = SPECIES_LIST.length;
  const fodderTotal = SPECIES_LIST.filter((s) => s.isFodder).length;
  const rate5 = GACHA_RATES.find((r) => r.rarity === 5)?.rate ?? 0;
  const rate5Pct = Number((rate5 * 100).toFixed(1));
  const pityRemain = Math.max(0, GACHA_PITY - pity);
  const pityFull = pityRemain <= 0;
  const pityPct = Math.min(100, Math.max(0, (pity / GACHA_PITY) * 100));

  const doSummon = (count: 1 | 10) => {
    const results = useGame.getState().summon(count);
    if (!results) {
      toast('召唤卷与钻石不足', 'error');
      playSfx('error');
      return;
    }
    const best = results.reduce((m, r) => Math.max(m, r.rarity), 0);
    playSfx(best >= 5 ? 'summon' : 'gacha');
    setGachaResults(results);
  };

  const featured = fiveStars[0];

  return (
    <div>
      {/* 卡池横幅 */}
      <div className="summon-banner mb8">
        <div className="sb-tag">星 界 召 唤</div>
        <div className="sb-art">
          <div className="sb-glow" />
          <Sprite speciesId={featured.id} scale={6} anim="idle" />
        </div>
        <div className="sb-name">{featured.name}</div>
        <div className="row gap4 mt4">
          <Tag color="gold">5★ 攻击型</Tag>
          <Tag color="red">火属性</Tag>
          <Tag color="dark">队长技：火系攻击 +28%</Tag>
        </div>
        <div className="fs11 t-muted tc mt6" style={{ maxWidth: 300, lineHeight: 1.5 }}>
          来自星界的灵兽回应你的召唤。十连必得 4★ 以上，累计 {GACHA_PITY} 抽必得 5★ 灵兽。
          <br />
          卡池共 {poolTotal} 种灵兽，含 {fodderTotal} 种 2★ 狗粮素材。
        </div>
      </div>

      {/* 保底进度 */}
      <div className={`panel tight mb8 pity-panel ${pityFull ? 'full' : ''}`}>
        <div className="row between mb4">
          <span className="fs12 t-muted">5★ 保底进度</span>
          <span className="fs12 t-gold">
            {pity}/{GACHA_PITY} 抽
          </span>
        </div>
        <div
          className={`pity-progress ${pityFull ? 'full' : ''}`}
          data-testid="pity-progress"
          role="progressbar"
          aria-label="5★ 保底进度"
          aria-valuemin={0}
          aria-valuemax={GACHA_PITY}
          aria-valuenow={Math.min(pity, GACHA_PITY)}
        >
          <div className="pity-track">
            <i style={{ width: `${pityPct}%` }} />
          </div>
          <span className="pity-pct">{Math.round(pityPct)}%</span>
        </div>
        <div className="row between mt6">
          <span
            className={`fs12 t-gold ${pityFull ? 'bold pity-remain-full' : ''}`}
            data-testid="pity-remain"
          >
            {pityFull ? '下一抽必出 5★' : `距离 5★ 保底还差 ${pityRemain} 抽`}
          </span>
        </div>
        <div className="pity-pills mt6">
          <span className="pity-pill gold">5★ 基础概率 {rate5Pct}%</span>
          <span className="pity-pill purple">十连保底 4★+</span>
          <span className="pity-pill">自然出 5★ 后计数清零</span>
        </div>
        <div className="fs10 t-dim mt6" data-testid="pity-rule" style={{ lineHeight: 1.5 }}>
          计数规则：每抽累计 1 次，满 {GACHA_PITY} 抽必出 5★；自然抽到 5★ 后计数清零。
          首十连新手保底（必出 5★）与十连 4★+ 保底属于额外保底，不重置 60 抽计数。
        </div>
        <div className="row between mt6 fs10 t-dim">
          <span>累计召唤 {stats.totalSummons} 次</span>
          <span>十连次数 {stats.tenPulls}</span>
        </div>
      </div>

      {/* 召唤按钮 */}
      <div className="summon-actions mb8">
        <button
          type="button"
          className="summon-btn one"
          disabled={!canSingle}
          data-testid="summon-single"
          onClick={() => doSummon(1)}
        >
          <span>召唤 ×1</span>
          <span className="cost-line">
            <Icon name={singleUseScroll ? 'scroll' : 'gem'} size={14} />
            {singleUseScroll ? `×${GACHA_COST.singleScrolls} 召唤卷` : `×${GACHA_COST.singleGems} 钻石`}
          </span>
          <span className="fs10" style={{ opacity: 0.75 }}>剩余 {singleUseScroll ? `${resources.scrolls} 卷` : `${formatNum(resources.gems)} 钻`}</span>
        </button>
        <button
          type="button"
          className="summon-btn ten"
          disabled={!canTen}
          data-testid="summon-ten"
          onClick={() => doSummon(10)}
        >
          <span>十连召唤</span>
          <span className="cost-line">
            <Icon name={tenUseScroll ? 'scroll' : 'gem'} size={14} />
            {tenUseScroll ? `×${GACHA_COST.tenScrolls} 召唤卷` : `×${GACHA_COST.tenGems} 钻石`}
          </span>
          <span className="fs10" style={{ opacity: 0.85 }}>必得 4★ 以上</span>
        </button>
      </div>

      {/* 概率 */}
      <SectionHead title="召唤概率" />
      <div className="panel tight mb8">
        <div className="pool-summary mb6">
          <div className="row between">
            <span className="pool-total">卡池共 {poolTotal} 种灵兽</span>
            <span className="fs10 t-dim">含 {fodderTotal} 种狗粮</span>
          </div>
          <div className="pool-rarity-row">
            {[5, 4, 3, 2].map((r) => (
              <span
                key={r}
                className="pool-rarity-chip"
                style={{ color: RARITY_COLOR[r], borderColor: withAlpha(RARITY_COLOR[r], 0.45) }}
              >
                {r}★ {poolCount(r)} 种
              </span>
            ))}
          </div>
        </div>
        {GACHA_RATES.map((r) => (
          <div key={r.rarity} className="rate-row">
            <span className="row gap4" style={{ color: RARITY_COLOR[r.rarity] }}>
              <Stars count={r.rarity} max={r.rarity} size="sm" />
              <span>{r.rarity}★ 灵兽</span>
            </span>
            <span className="row gap6">
              <span className="bold" style={{ color: RARITY_COLOR[r.rarity] }}>{Math.round(r.rate * 100)}%</span>
              <span className="fs10 t-dim">{poolCount(r.rarity)} 种</span>
            </span>
          </div>
        ))}
        <div className="divider" />
        <div className="fs11 t-muted" style={{ lineHeight: 1.6 }}>
          · 每 {GACHA_PITY} 抽必定出现 5★ 灵兽（出 5★ 后计数清零）
          <br />
          · 十连召唤至少包含 1 只 4★ 及以上灵兽
          <br />
          · 重复灵兽可用于升星或作为素材，不会浪费
        </div>
      </div>

      {/* 5★ 预览 */}
      <SectionHead title="5★ 灵兽" more="图鉴" onMore={() => useUi.getState().openCollection()} />
      <div className="col gap6 mb8">
        {fiveStars.map((sp) => (
          <div
            key={sp.id}
            className="picker-row"
            style={{ borderColor: withAlpha('#ffcf5c', 0.45) }}
            onClick={() => { playSfx('click'); openSpeciesInfo(sp.id); }}
          >
            <Sprite speciesId={sp.id} scale={4} size={52} />
            <div className="grow">
              <div className="row gap4">
                <span className="fs13 t-gold bold">{sp.name}</span>
                <span className="fs10 t-muted">「{sp.title}」</span>
              </div>
              <div className="fs10 t-muted ellipsis" style={{ maxWidth: 240 }}>{sp.leader?.desc ?? loreOf(sp.id)}</div>
            </div>
            <Tag color="dark">{ELEMENTS[sp.element].name}</Tag>
          </div>
        ))}
      </div>

      {/* 4★ 预览 */}
      <SectionHead title="4★ 灵兽" />
      <div className="codex-grid">
        {fourStars.map((sp) => (
          <div
            key={sp.id}
            className="codex-cell"
            style={{ ['--el' as string]: ELEMENTS[sp.element].color, ['--el-soft' as string]: withAlpha(ELEMENTS[sp.element].dark, 0.55) } as CSSProperties}
            onClick={() => { playSfx('click'); openSpeciesInfo(sp.id); }}
          >
            <Sprite speciesId={sp.id} scale={4} size={60} />
            <div className="cc-name">{sp.name}</div>
            <Stars count={4} max={4} size="sm" />
          </div>
        ))}
      </div>

      <div className="tc mt10">
        <Btn size="sm" variant="ghost" onClick={() => { playSfx('click'); useUi.getState().openCollection(); }}>
          <Icon name="book" size={14} /> 查看完整图鉴
        </Btn>
      </div>
    </div>
  );
}
