import { useEffect, useMemo, useState } from 'react';
import { Btn, ElementBadge, Icon, Modal, Sprite, Stars, Tag } from '../components/ui';
import { useGame, eligibleStarUpMaterials, autoSelectStarUpMaterials, monsterStats } from '../game/store';
import { useUi } from '../game/uiStore';
import { SPECIES_MAP, getSpecies } from '../data/species';
import { MAX_STAR, STAR_UP_COST, formatNum } from '../game/constants';
import { previewStarUp, maxLevelOf, runesOfMonster } from '../game/stats';
import { SKILL_MAX_LEVEL, maxSkillLevelForStar } from '../game/skills';
import { playSfx } from '../audio/sfx';

type StarUpSort = 'fodder' | 'star' | 'level';

const SORT_OPTIONS: { id: StarUpSort; label: string }[] = [
  { id: 'fodder', label: '狗粮优先' },
  { id: 'star', label: '低星优先' },
  { id: 'level', label: '低等级优先' },
];

const fodderRank = (speciesId: string) => (SPECIES_MAP[speciesId]?.isFodder ? 0 : 1);

export function StarUpModal() {
  const id = useUi((s) => s.starUpId);
  const close = useUi((s) => s.closeStarUp);
  const toast = useUi((s) => s.toast);
  const monsters = useGame((s) => s.monsters);
  const team = useGame((s) => s.team);
  const runes = useGame((s) => s.runes);
  const starUps = useGame((s) => s.stats.starUps);

  const [selected, setSelected] = useState<string[]>([]);
  const [fodderOnly, setFodderOnly] = useState(true);
  const [sortMode, setSortMode] = useState<StarUpSort>('fodder');
  /** 升星成功后的成功态（不再直接跳到下一星级条件） */
  const [success, setSuccess] = useState<{ name: string; fromStar: number; toStar: number; cap: number } | null>(null);
  const monster = monsters.find((m) => m.id === id);
  const star = monster?.star ?? 0;

  useEffect(() => {
    setSelected([]);
  }, [id, star]);

  useEffect(() => {
    setSuccess(null);
  }, [id]);

  const eligible = useMemo(() => {
    if (!id) return [];
    const list = eligibleStarUpMaterials({ monsters, team }, id);
    return list.sort((a, b) => {
      const af = getSpecies(a.speciesId).isFodder ? 0 : 1;
      const bf = getSpecies(b.speciesId).isFodder ? 0 : 1;
      return af - bf || a.level - b.level || a.createdAt - b.createdAt;
    });
  }, [id, monsters, team]);

  const visible = useMemo(() => {
    const list = fodderOnly ? eligible.filter((m) => SPECIES_MAP[m.speciesId]?.isFodder) : eligible;
    const sorted = [...list];
    if (sortMode === 'star') {
      sorted.sort(
        (a, b) =>
          a.star - b.star ||
          fodderRank(a.speciesId) - fodderRank(b.speciesId) ||
          a.level - b.level ||
          a.createdAt - b.createdAt
      );
    } else if (sortMode === 'level') {
      sorted.sort(
        (a, b) =>
          a.level - b.level ||
          fodderRank(a.speciesId) - fodderRank(b.speciesId) ||
          a.star - b.star ||
          a.createdAt - b.createdAt
      );
    } else {
      sorted.sort(
        (a, b) =>
          fodderRank(a.speciesId) - fodderRank(b.speciesId) ||
          a.star - b.star ||
          a.level - b.level ||
          a.createdAt - b.createdAt
      );
    }
    return sorted;
  }, [eligible, fodderOnly, sortMode]);

  if (!monster) return null;

  const sp = getSpecies(monster.speciesId);
  const isMaxStar = monster.star >= MAX_STAR;
  const need = STAR_UP_COST[monster.star] ?? 0;
  const maxLv = maxLevelOf(monster.star);
  const isFullLevel = monster.level >= maxLv;
  const validSelected = selected.filter((sid) => eligible.some((e) => e.id === sid));
  const hiddenSelected = validSelected.filter((sid) => !visible.some((m) => m.id === sid)).length;
  const fodderCount = eligible.filter((m) => SPECIES_MAP[m.speciesId]?.isFodder).length;
  const preview = previewStarUp(sp, monster, runesOfMonster(monster, runes));

  const toggle = (mid: string) => {
    if (validSelected.includes(mid)) {
      playSfx('cancel');
      setSelected(validSelected.filter((x) => x !== mid));
    } else if (validSelected.length >= need) {
      playSfx('error');
      toast(`升星需要 ${need} 只同星级素材，已选满`, 'info');
    } else {
      playSfx('click');
      setSelected([...validSelected, mid]);
    }
  };

  const autoSelect = () => {
    const auto = autoSelectStarUpMaterials({ monsters, team }, monster.id);
    setSelected(auto);
    playSfx(auto.length > 0 ? 'confirm' : 'error');
    if (auto.length === 0) toast('没有可用的同星级素材', 'error');
    else {
      const mats = auto.map((sid) => monsters.find((m) => m.id === sid)).filter((m): m is NonNullable<typeof m> => Boolean(m));
      const leveled = mats.filter((m) => m.level > 1).length;
      toast(
        leveled > 0
          ? `已智能填充 ${auto.length} 只素材（含 ${leveled} 只已升级单位，请核对名单）`
          : `已智能填充 ${auto.length} 只 Lv.1 素材，请核对名单`,
        'info'
      );
    }
  };

  const confirm = () => {
    if (isMaxStar || !isFullLevel || validSelected.length !== need) return;
    const fromStar = monster.star;
    const newStar = useGame.getState().starUp(monster.id, validSelected);
    if (newStar === null) {
      playSfx('error');
      toast('升星失败：请确认素材未锁定、未上阵且数量正确', 'error');
      return;
    }
    playSfx('starup');
    toast(`升星成功！${sp.name} 升至 ${newStar}★，等级上限提升至 ${maxLevelOf(newStar)} 级`, 'reward');
    setSuccess({ name: sp.name, fromStar, toStar: newStar, cap: maxLevelOf(newStar) });
  };

  const selectedMats = validSelected
    .map((sid) => eligible.find((e) => e.id === sid))
    .filter((m): m is NonNullable<typeof m> => Boolean(m));
  const leveledSelected = selectedMats.filter((m) => m.level > 1);

  const statRows: [string, number, number][] = [
    ['生命', preview.before.hp, preview.after.hp],
    ['攻击', preview.before.atk, preview.after.atk],
    ['防御', preview.before.def, preview.after.def],
    ['速度', preview.before.spd, preview.after.spd],
    ['战力', preview.before.power, preview.after.power],
  ];

  if (success) {
    return (
      <Modal
        title={`升星成功 · ${success.name}`}
        onClose={close}
        testId="starup-modal"
        footer={
          <Btn grow onClick={close} testId="starup-success-ok">
            完成
          </Btn>
        }
      >
        <div className="tc" data-testid="starup-success" style={{ padding: '12px 6px' }}>
          <div className={`row star-aura ${success.toStar >= 5 ? 'high-star' : ''}`} style={{ justifyContent: 'center' }}>
            <Sprite speciesId={monster.speciesId} scale={6} size={84} />
          </div>
          <div className="fs16 t-gold bold mt8">升星成功！</div>
          <div className="row gap6 mt6" style={{ justifyContent: 'center' }}>
            <Stars count={success.fromStar} max={6} size="lg" />
            <span className="t-gold">→</span>
            <Stars count={success.toStar} max={6} size="lg" />
          </div>
          <div className="fs12 mt6">
            {success.name} 已升至 {success.toStar}★，等级上限提升至 Lv.{success.cap}
          </div>
          {success.toStar >= 5 && (
            <div className="starup-milestone mt8" data-testid="starup-milestone">
              <div className="fs12 t-gold bold">
                {success.toStar >= 6 ? '★ 6★ 里程碑达成 · 终极形态' : '★ 5★ 里程碑达成 · 解锁光环形象'}
              </div>
              <div className="fs11 mt2">
                已解锁 {success.toStar}★ 专属光环形象与技能等级上限 Lv.{Math.min(SKILL_MAX_LEVEL, maxSkillLevelForStar(success.toStar))}；
                {success.toStar < 6
                  ? `升至 6★ 还需满级 Lv.${maxLevelOf(success.toStar)} + ${STAR_UP_COST[success.toStar] ?? 0} 只 ${success.toStar}★ 素材。`
                  : '技能可继续升级至 Lv.5，享受完整成长。'}
              </div>
            </div>
          )}
          <div className="fs10 t-muted mt6">继续升级、强化符文，或为下一次升星准备同星级素材吧。</div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      title={`升星 · ${sp.name}`}
      onClose={close}
      testId="starup-modal"
      footer={
        <>
          <Btn variant="ghost" grow onClick={close}>
            取消
          </Btn>
          <Btn
            grow
            sfx={null}
            disabled={isMaxStar || !isFullLevel || validSelected.length !== need}
            testId="starup-confirm"
            onClick={confirm}
          >
            <Icon name="up" size={16} /> 确认升星
          </Btn>
        </>
      }
    >
      {/* 目标 */}
      <div className="row gap8 mb8">
        <Sprite speciesId={monster.speciesId} scale={5} size={72} />
        <div className="grow">
          <div className="row gap6">
            <span className="fs16 bold">{sp.name}</span>
            <ElementBadge element={sp.element} size="sm" />
          </div>
          <div className="row gap6 mt4">
            <Stars count={monster.star} max={6} size="lg" />
            {!isMaxStar && (
              <>
                <span className="t-gold">→</span>
                <Stars count={monster.star + 1} max={6} size="lg" />
              </>
            )}
          </div>
          <div className="fs11 t-muted mt4">
            Lv.{monster.level}/{maxLv}
            {isMaxStar ? ' · 已达最高星级' : ` · 升星后等级上限 ${maxLv} → ${preview.capAfter}`}
          </div>
        </div>
      </div>

      {starUps === 0 && !isMaxStar && (
        <div className="tut-guide mb8" data-testid="starup-guide">
          {monster.star === 2 ? (
            <>
              <div className="bold t-gold fs12 mb4">首次升星指引</div>
              <div className="fs11" style={{ lineHeight: 1.55 }}>
                首次升星建议从 2★ 灵兽开始：升到 3★ 需要满级 + 2 只 2★ 素材。
                素材来源：召唤获得的 2★ 灵兽，或让 2★ 狗粮随队出战升到满级。
              </div>
            </>
          ) : (
            <div className="fs11" style={{ lineHeight: 1.55 }}>
              2★→3★ 是最容易完成的第一步升星
            </div>
          )}
        </div>
      )}

      {isMaxStar ? (
        <div className="panel tc" style={{ padding: '18px 10px' }}>
          <Icon name="crown" size={32} style={{ margin: '0 auto 6px' }} />
          <div className="fs14 t-gold">已达最高星级（6★）</div>
          <div className="fs11 t-muted mt4">继续升级、强化符文，让它成为队伍的核心战力吧！</div>
        </div>
      ) : (
        <>
          {/* 属性预览 */}
          <div className="fs12 t-gold mb6">升星属性预览</div>
          <div className="starup-preview mb8">
            <div className="starup-col">
              <span className="sc-title">当前 {monster.star}★</span>
              {statRows.map(([k, b]) => (
                <span key={k} className="row between">
                  <span className="t-muted">{k}</span>
                  <span>{formatNum(b)}</span>
                </span>
              ))}
              <span className="row between">
                <span className="t-muted">等级上限</span>
                <span>{preview.capBefore}</span>
              </span>
            </div>
            <div className="arrow">▶</div>
            <div className="starup-col">
              <span className="sc-title t-gold">升星后 {monster.star + 1}★</span>
              {statRows.map(([k, b, a]) => (
                <span key={k} className="row between">
                  <span className="t-muted">{k}</span>
                  <span className="t-green">
                    {formatNum(a)}
                    {a > b ? ` (+${formatNum(a - b)})` : ''}
                  </span>
                </span>
              ))}
              <span className="row between">
                <span className="t-muted">等级上限</span>
                <span className="t-green">{preview.capAfter}</span>
              </span>
            </div>
          </div>

          {/* 条件 */}
          <div className="fs12 t-gold mb6">升星条件</div>
          <div className="panel tight dark mb8">
            <div className="row gap6" style={{ padding: '3px 0' }}>
              <Icon name={isFullLevel ? 'check' : 'close'} size={14} />
              <span className={`fs12 ${isFullLevel ? 't-green' : 't-red'}`}>
                等级达到上限：Lv.{monster.level}/{maxLv}
              </span>
              {!isFullLevel && <span className="fs10 t-dim">（使用灵露或出战升级）</span>}
            </div>
            <div className="row gap6" style={{ padding: '3px 0' }}>
              <Icon name={eligible.length >= need ? 'check' : 'close'} size={14} />
              <span className={`fs12 ${eligible.length >= need ? 't-green' : 't-red'}`}>
                同星级素材：可用 {eligible.length} 只 / 需要 {need} 只（{monster.star}★，未锁定且未上阵）
              </span>
            </div>
          </div>

          {/* 素材选择 */}
          <div className="row between mb6">
            <span className="fs12 t-gold">
              选择素材 · 已选 {validSelected.length}/{need}
            </span>
            <Btn size="xs" variant="secondary" sfx={null} testId="starup-auto" onClick={autoSelect}>
              <Icon name="auto" size={12} /> 智能填充
            </Btn>
          </div>

          {selectedMats.length > 0 && (
            <div className="panel tight dark mb8" data-testid="starup-selected-list">
              <div className="fs10 t-muted mb4">
                已选素材名单（升星后将被消耗）：
              </div>
              <div className="row wrap gap4">
                {selectedMats.map((m) => {
                  const msp = getSpecies(m.speciesId);
                  return (
                    <span
                      key={m.id}
                      className={`starup-mat-chip ${m.level > 1 ? 'warn' : ''}`}
                      data-testid={`starup-selected-${m.id}`}
                    >
                      {msp.name} {m.star}★ Lv.{m.level}
                    </span>
                  );
                })}
              </div>
              {leveledSelected.length > 0 && (
                <div className="fs10 t-red mt4" data-testid="starup-leveled-warn">
                  注意：其中有 {leveledSelected.length} 只已升级的单位（Lv.{leveledSelected.map((m) => m.level).join('/')}），确认后会被作为素材消耗。
                </div>
              )}
            </div>
          )}

          {eligible.length > 0 && (
            <div className="starup-filter mb8">
              <div className="starup-filter-row">
                <button
                  type="button"
                  className={`starup-filter-toggle ${fodderOnly ? 'on' : ''}`}
                  data-testid="starup-fodder-only"
                  aria-pressed={fodderOnly}
                  onClick={() => {
                    playSfx('click');
                    setFodderOnly((v) => !v);
                  }}
                >
                  <span className="starup-filter-box">{fodderOnly && <Icon name="check" size={10} />}</span>
                  仅显示狗粮
                  <span className="starup-filter-count">
                    {fodderCount}/{eligible.length}
                  </span>
                </button>
                <div className="chip-row grow starup-sort-row">
                  {SORT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`chip ${sortMode === opt.id ? 'active' : ''}`}
                      data-testid={`starup-sort-${opt.id}`}
                      aria-pressed={sortMode === opt.id}
                      onClick={() => {
                        playSfx('click');
                        setSortMode(opt.id);
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              {hiddenSelected > 0 && (
                <div className="starup-filter-note mt6">
                  已选素材中有 {hiddenSelected} 只被当前筛选隐藏，仍会计入升星消耗
                </div>
              )}
            </div>
          )}

          {eligible.length === 0 ? (
            <div className="empty">
              没有可用的 {monster.star}★ 素材。
              <br />
              可让 2★ 狗粮随队出战升到满级，或通过召唤获得更多同星级灵兽。
            </div>
          ) : visible.length === 0 ? (
            <div className="empty">
              当前筛选下没有可用的 {monster.star}★ 素材。
              <br />
              <button
                type="button"
                className="starup-empty-reset"
                onClick={() => {
                  playSfx('click');
                  setFodderOnly(false);
                }}
              >
                显示全部素材（{eligible.length} 只）
              </button>
            </div>
          ) : (
            <div className="picker-list">
              {visible.map((m) => {
                const msp = getSpecies(m.speciesId);
                const on = validSelected.includes(m.id);
                const full = !on && validSelected.length >= need;
                const p = monsterStats({ runes }, m).power;
                return (
                  <div
                    key={m.id}
                    className={`picker-row ${on ? 'selected' : ''} ${full ? 'disabled' : ''}`}
                    data-testid={`starup-mat-${m.id}`}
                    onClick={() => toggle(m.id)}
                  >
                    <div className={`picker-check ${on ? 'on' : ''}`}>{on && <Icon name="check" size={12} />}</div>
                    <Sprite speciesId={m.speciesId} scale={4} size={38} />
                    <div className="grow">
                      <div className="row gap4">
                        <span className="fs13">{msp.name}</span>
                        {msp.isFodder && <Tag color="green">狗粮</Tag>}
                      </div>
                      <div className="row gap4 fs10 t-muted">
                        <Stars count={m.star} max={6} size="sm" />
                        <span>Lv.{m.level}/{maxLevelOf(m.star)}</span>
                        <span className="t-gold">战力 {formatNum(p)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="fs10 t-dim mt8" style={{ lineHeight: 1.5 }}>
            升星后素材会被消耗，素材身上的符文会自动卸下回到背包。升星会重置当前经验，但等级保留。
          </div>
        </>
      )}
    </Modal>
  );
}
