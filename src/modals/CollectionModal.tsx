import { useMemo } from 'react';
import type { CSSProperties } from 'react';
import { Bar, Btn, ElementBadge, Icon, Modal, Sprite, Stars, Tag } from '../components/ui';
import { useGame, collectionViews } from '../game/store';
import { useUi } from '../game/uiStore';
import { SPECIES_LIST, SPECIES_MAP } from '../data/species';
import { loreOf } from '../data/lore';
import { ELEMENTS, ROLES, formatNum } from '../game/constants';
import { computeStats } from '../game/stats';
import { collectionBonus, nextBondTier } from '../game/bonds';
import { playSfx } from '../audio/sfx';
import type { RewardSummary } from '../game/types';

type MilestoneReward = Partial<
  Pick<RewardSummary, 'gold' | 'gems' | 'scrolls' | 'potionSmall' | 'potionMedium' | 'potionLarge'>
>;

function milestoneRewardText(r: MilestoneReward): string {
  const parts: string[] = [];
  if (r.gold) parts.push(`金币 ${formatNum(r.gold)}`);
  if (r.gems) parts.push(`钻石 ${r.gems}`);
  if (r.scrolls) parts.push(`召唤卷 ${r.scrolls}`);
  if (r.potionSmall) parts.push(`小灵露 ${r.potionSmall}`);
  if (r.potionMedium) parts.push(`中灵露 ${r.potionMedium}`);
  if (r.potionLarge) parts.push(`大灵露 ${r.potionLarge}`);
  return parts.join(' · ') || '奖励';
}

export function CollectionModal() {
  const open = useUi((s) => s.collectionOpen);
  const close = useUi((s) => s.closeCollection);
  const openSpeciesInfo = useUi((s) => s.openSpeciesInfo);
  const toast = useUi((s) => s.toast);
  const discovered = useGame((s) => s.discovered);
  const collectionClaimed = useGame((s) => s.collectionClaimed);
  const monsters = useGame((s) => s.monsters);

  const milestones = useMemo(
    () => collectionViews({ discovered, collectionClaimed }),
    [discovered, collectionClaimed]
  );

  const owned = useMemo(() => {
    const map: Record<string, number> = {};
    for (const m of monsters) map[m.speciesId] = (map[m.speciesId] ?? 0) + 1;
    return map;
  }, [monsters]);

  if (!open) return null;

  const rarities = [5, 4, 3, 2] as const;
  const milestoneClaimable = milestones.filter((m) => m.complete && !m.claimed).length;
  const bond = collectionBonus(discovered.length, SPECIES_LIST.length);
  const nextBond = nextBondTier(discovered.length, SPECIES_LIST.length);

  const handleClaimMilestone = (id: string) => {
    const def = milestones.find((m) => m.def.id === id)?.def;
    const res = useGame.getState().claimCollectionReward(id);
    if (!res) {
      playSfx('error');
      toast('尚未达成或已领取', 'error');
      return;
    }
    playSfx('coin');
    toast(`领取成功：${def ? milestoneRewardText(def.reward) : '奖励'}`, 'reward');
  };

  return (
    <Modal
      title={`星契图鉴（${discovered.length}/${SPECIES_LIST.length}）`}
      onClose={close}
      testId="collection-modal"
      footer={
        <Btn variant="ghost" block onClick={close}>
          关闭
        </Btn>
      }
    >
      <div className="row gap8 mb8">
        <Bar className="grow" value={discovered.length} max={SPECIES_LIST.length} />
        <span className="fs11 t-gold">{Math.round((discovered.length / SPECIES_LIST.length) * 100)}%</span>
      </div>

      <div className="bond-box mb8" data-testid="collection-bond">
        <div className="fs11 bold t-gold">
          星契羁绊 · 当前加成：金币 +{bond.goldPct}% · 灵兽经验 +{bond.unitExpPct}% · 符文粉尘 +{bond.dustPct}%
        </div>
        <div className="fs10 t-dim mt2">
          {nextBond
            ? `再收集 ${nextBond.remain} 种（达到 ${nextBond.at}/${SPECIES_LIST.length} 种）→ 金币/灵兽经验 +${nextBond.goldPct}%、符文粉尘 +${nextBond.dustPct}%`
            : '已达最高档位（满图鉴 +6% 金币/灵兽经验，+2% 符文粉尘）'}
        </div>
        <div className="fs10 t-dim mt2">
          仅加成金币、灵兽经验与符文粉尘等非战斗收益（每 5 种 +1%，封顶 +6%；粉尘每 10 种 +1%，封顶 +2%），不影响战斗数值。
        </div>
      </div>

      <div className="section-head" style={{ marginTop: 8 }}>
        <span className="row gap6">
          <Icon name="gift" size={16} />
          <span>收集里程碑</span>
        </span>
        <span className="fs10 t-dim">可领取 {milestoneClaimable}</span>
      </div>
      <div className="milestone-list mb8">
        {milestones.map((v) => {
          const remain = Math.max(0, v.def.need - discovered.length);
          return (
            <div
              key={v.def.id}
              className={`milestone-item ${v.complete ? 'complete' : ''} ${v.claimed ? 'claimed' : ''}`}
              data-testid={`collection-milestone-${v.def.id}`}
            >
              <div className="ms-icon">
                <Icon name={v.def.icon} size={18} />
              </div>
              <div className="grow">
                <div className="row gap6 wrap">
                  <span className="ms-title">{v.def.title}</span>
                  {v.claimed ? (
                    <Tag color="dark">已领取</Tag>
                  ) : v.complete ? (
                    <Tag color="green">可领取</Tag>
                  ) : (
                    <span className="fs10 t-dim">还差 {remain} 种</span>
                  )}
                </div>
                <div className="ms-desc">{v.def.desc}</div>
                <div className="row gap6 mt4">
                  <Bar
                    thin
                    className="grow"
                    value={v.progress}
                    max={v.def.need}
                    label={`${discovered.length}/${v.def.need}`}
                  />
                </div>
                <div className="ms-reward">{milestoneRewardText(v.def.reward)}</div>
              </div>
              <Btn
                size="sm"
                variant={v.complete && !v.claimed ? 'gold' : 'ghost'}
                sfx={null}
                disabled={!v.complete || v.claimed}
                testId={`collection-claim-${v.def.id}`}
                onClick={() => handleClaimMilestone(v.def.id)}
              >
                {v.claimed ? '已领取' : v.complete ? '领取' : '未达成'}
              </Btn>
            </div>
          );
        })}
      </div>
      {rarities.map((rar) => {
        const list = SPECIES_LIST.filter((s) => s.baseStar === rar);
        return (
          <div key={rar}>
            <div className="section-head" style={{ marginTop: 8 }}>
              <span className="row gap6">
                <Stars count={rar} max={rar} size="sm" />
                <span>{rar}★ 灵兽</span>
              </span>
              <span className="fs10 t-dim">
                {list.filter((s) => discovered.includes(s.id)).length}/{list.length}
              </span>
            </div>
            <div className="codex-grid">
              {list.map((sp) => {
                const known = discovered.includes(sp.id);
                const count = owned[sp.id] ?? 0;
                const el = ELEMENTS[sp.element];
                return (
                  <div
                    key={sp.id}
                    className={`codex-cell ${known ? '' : 'unknown'}`}
                    data-testid={`codex-${sp.id}`}
                    style={
                      known
                        ? ({
                            ['--el' as string]: el.color,
                            ['--el-soft' as string]: `${el.dark}99`,
                          } as CSSProperties)
                        : undefined
                    }
                    onClick={() => {
                      if (!known) {
                        playSfx('error');
                        toast('尚未发现这只灵兽，去召唤或关卡里找找看吧', 'info');
                        return;
                      }
                      playSfx('click');
                      openSpeciesInfo(sp.id);
                    }}
                  >
                    <Sprite speciesId={sp.id} scale={4} size={60} />
                    <div className="cc-name">{known ? sp.name : '？？？'}</div>
                    {known ? (
                      <div className="row gap2">
                        <ElementBadge element={sp.element} size="sm" />
                        {count > 0 && <span className="fs10 t-gold">×{count}</span>}
                      </div>
                    ) : (
                      <span className="fs10 t-dim">未发现</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </Modal>
  );
}

export function SpeciesInfoModal() {
  const id = useUi((s) => s.speciesInfoId);
  const close = useUi((s) => s.closeSpeciesInfo);
  const monsters = useGame((s) => s.monsters);

  const sp = id ? SPECIES_MAP[id] : undefined;
  if (!sp) return null;

  const el = ELEMENTS[sp.element];
  const role = ROLES[sp.role];
  const owned = monsters.filter((m) => m.speciesId === sp.id).length;
  const stats = computeStats(sp, sp.baseStar, 1, []);

  return (
    <Modal
      title={`${sp.name}「${sp.title}」`}
      onClose={close}
      testId="species-modal"
      footer={
        <Btn variant="ghost" block onClick={close}>
          关闭
        </Btn>
      }
    >
      <div
        className="detail-hero mb8"
        style={{ ['--el' as string]: el.color, ['--el-soft' as string]: `${el.dark}aa` } as CSSProperties}
      >
        <div className="detail-art">
          <ElementBadge element={sp.element} size="lg" />
          <Sprite speciesId={sp.id} scale={6} size={94} anim="idle" />
        </div>
        <div className="detail-info">
          <div className="detail-name">
            {sp.name}
            <small>「{sp.title}」</small>
          </div>
          <Stars count={sp.baseStar} max={6} size="lg" />
          <div className="row wrap gap4 mt4">
            <Tag color="dark">
              {el.name}属性 · {role.name}
            </Tag>
            {sp.isFodder && <Tag color="green">升星素材</Tag>}
            {owned > 0 && <Tag color="gold">已拥有 ×{owned}</Tag>}
          </div>
          <div className="fs11 t-muted mt4" style={{ lineHeight: 1.5 }}>{role.desc}</div>
        </div>
      </div>

      <div className="fs12 t-muted mb8" style={{ lineHeight: 1.6 }}>{loreOf(sp.id)}</div>

      <div className="fs12 t-gold mb6">初始面板（{sp.baseStar}★ Lv.1 · 无符文）</div>
      <div className="stat-grid mb8">
        {(
          [
            ['生命', stats.hp],
            ['攻击', stats.atk],
            ['防御', stats.def],
            ['速度', stats.spd],
            ['暴击率', `${stats.critRate}%`],
            ['暴击伤害', `${stats.critDmg}%`],
            ['效果命中', `${stats.acc}%`],
            ['效果抵抗', `${stats.res}%`],
          ] as [string, number | string][]
        ).map(([k, v]) => (
          <div key={k} className="stat-cell">
            <span className="k">{k}</span>
            <span className="v">{typeof v === 'number' ? formatNum(v) : v}</span>
          </div>
        ))}
      </div>

      {sp.leader && (
        <>
          <div className="fs12 t-gold mb6">队长技能</div>
          <div className="row gap6 panel tight dark mb8">
            <Icon name="crown" size={18} />
            <span className="fs12">{sp.leader.desc}</span>
            <Tag color="purple">队长位生效</Tag>
          </div>
        </>
      )}

      <div className="fs12 t-gold mb6">技能</div>
      {sp.skills.map((sk, i) => (
        <div key={sk.id} className="skill-item">
          <div className="skill-icon">
            <Icon name={sk.icon} size={22} />
          </div>
          <div className="grow">
            <div className="row gap6">
              <span className="sk-name">{sk.name}</span>
              <Tag color={i === 0 ? 'dark' : 'blue'}>{i === 0 ? '普通攻击' : sk.cooldown > 0 ? `冷却 ${sk.cooldown} 回合` : '主动'}</Tag>
              {sk.aoe && <Tag color="purple">群体</Tag>}
            </div>
            <div className="sk-desc">{sk.desc}</div>
          </div>
        </div>
      ))}

      <div className="fs11 t-muted mt6" style={{ lineHeight: 1.6 }}>
        属性克制：{el.desc}。克制时伤害 ×1.25，被克制时 ×0.8。
      </div>
    </Modal>
  );
}
