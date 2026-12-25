import { useMemo } from 'react';
import type { CSSProperties } from 'react';
import { Btn, ElementBadge, Icon, Modal, Sprite, Stars, Tag, elementVars } from '../components/ui';
import { useGame, monsterStats, teamPower } from '../game/store';
import { useUi } from '../game/uiStore';
import { getSpecies } from '../data/species';
import { ELEMENTS, formatNum } from '../game/constants';
import { playSfx } from '../audio/sfx';

export function TeamModal() {
  const open = useUi((s) => s.teamModalOpen);
  const close = useUi((s) => s.closeTeamModal);
  const toast = useUi((s) => s.toast);

  const monsters = useGame((s) => s.monsters);
  const team = useGame((s) => s.team);
  const runes = useGame((s) => s.runes);

  const rows = useMemo(() => {
    return monsters
      .map((m) => ({ m, sp: getSpecies(m.speciesId), power: monsterStats({ runes }, m).power }))
      .sort((a, b) => b.power - a.power);
  }, [monsters, runes]);

  const power = useMemo(() => teamPower({ monsters, team, runes }), [monsters, team, runes]);

  if (!open) return null;

  const leaderMonster = monsters.find((m) => m.id === team[0]);
  const leaderSp = leaderMonster ? getSpecies(leaderMonster.speciesId) : null;
  const leaderSkill = leaderSp?.leader;

  const toggle = (id: string) => {
    if (team.includes(id)) {
      useGame.getState().setTeam(team.filter((x) => x !== id));
      playSfx('cancel');
    } else {
      if (team.length >= 4) {
        toast('队伍已满（最多 4 只），请先点击上方槽位下阵', 'error');
        playSfx('error');
        return;
      }
      useGame.getState().setTeam([...team, id]);
      playSfx('confirm');
    }
  };

  return (
    <Modal
      title="队伍编队"
      onClose={close}
      testId="team-modal"
      headExtra={<span className="fs11 t-gold">战力 {formatNum(power)}</span>}
      footer={
        <>
          <Btn
            variant="secondary"
            grow
            size="sm"
            sfx="confirm"
            testId="team-recommend"
            onClick={() => {
              useGame.getState().recommendTeam();
              toast('已按战力自动编队', 'success');
            }}
          >
            <Icon name="star" size={14} /> 推荐编队
          </Btn>
          <Btn
            variant="ghost"
            grow
            size="sm"
            sfx="confirm"
            testId="team-fodder"
            onClick={() => {
              useGame.getState().autoTeamFodder();
              toast('已安排最强灵兽带 3 只狗粮出战', 'success');
            }}
          >
            <Icon name="paw" size={14} /> 狗粮队
          </Btn>
          <Btn grow size="sm" onClick={close}>
            完成
          </Btn>
        </>
      }
    >
      <div className="fs11 t-muted mb6">出战队伍（点击槽位可下阵）。队长由队伍第一只灵兽担任，队长技全队生效。</div>
      {leaderMonster && leaderSp && leaderSkill ? (
        <div className="leader-skill mb8" data-testid="team-leader-skill">
          <div className="fs11 bold t-gold">
            队长技 · {leaderSp.name}「{leaderSp.title}」：{leaderSkill.desc}
          </div>
          <div className="fs10 t-dim mt2">
            {leaderSkill.scope === 'element' && leaderSkill.element
              ? `仅对${ELEMENTS[leaderSkill.element].name}属性队友生效；把具有全队队长技的灵兽放在第 1 位可让全队受益。`
              : '对全队所有灵兽生效；队长由队伍第 1 位担任，可在下方调整上阵顺序。'}
          </div>
        </div>
      ) : (
        <div className="leader-skill mb8 fs11 t-muted" data-testid="team-leader-skill">
          当前没有队长（请先上阵至少 1 只灵兽）。
        </div>
      )}
      <div className="team-strip mb8">
        {[0, 1, 2, 3].map((i) => {
          const id = team[i];
          const m = monsters.find((x) => x.id === id);
          if (!m) {
            return (
              <div key={`e${i}`} className="team-slot empty">
                <Icon name="plus" size={18} />
                <span className="fs10">空缺</span>
              </div>
            );
          }
          const sp = getSpecies(m.speciesId);
          const naked = Object.keys(m.runes).length === 0;
          return (
            <div
              key={m.id}
              className={`team-slot ${m.star >= 5 ? 'star-aura' : ''}`}
              style={elementVars(sp.element) as CSSProperties}
              data-testid={`team-slot-${i}`}
              onClick={() => toggle(m.id)}
            >
              {i === 0 ? (
                <div className="ts-lv" style={{ fontFamily: 'var(--font-cn)', fontSize: 12, color: '#ffcf5c', padding: '1px 3px' }}>
                  队长
                </div>
              ) : (
                <div className="ts-lv">Lv.{m.level}</div>
              )}
              {naked && <span className="ts-warn" data-testid={`team-naked-${i}`}>裸装</span>}
              <Sprite speciesId={m.speciesId} scale={4} />
              <div className="ts-name">{sp.name}</div>
              <Stars count={m.star} max={6} size="sm" />
            </div>
          );
        })}
      </div>

      <div className="fs11 t-muted mb6">全部灵兽（按战力排序）</div>
      <div className="picker-list">
        {rows.map(({ m, sp, power: p }) => {
          const inTeam = team.includes(m.id);
          const naked = Object.keys(m.runes).length === 0;
          return (
            <div key={m.id} className={`picker-row ${inTeam ? 'selected' : ''}`} data-testid={`team-row-${m.id}`}>
              <Sprite speciesId={m.speciesId} scale={4} size={40} />
              <ElementBadge element={sp.element} size="sm" />
              <div className="grow">
                <div className="row gap4">
                  <span className="fs13">{sp.name}</span>
                  {sp.isFodder && <Tag color="green">素材</Tag>}
                  {naked && <Tag color="red">未配装</Tag>}
                  {m.locked && <Icon name="lock" size={12} />}
                </div>
                <div className="row gap4 fs10 t-muted">
                  <Stars count={m.star} max={6} size="sm" />
                  <span>Lv.{m.level}</span>
                  <span className="t-gold">战力 {formatNum(p)}</span>
                </div>
              </div>
              {naked && (
                <Btn
                  size="xs"
                  variant="blue"
                  sfx="confirm"
                  testId={`team-equip-${m.id}`}
                  onClick={() => {
                    const n = useGame.getState().quickEquip(m.id);
                    if (n > 0) toast(`已为 ${sp.name} 自动配装 ${n} 枚符文`, 'success');
                    else toast('符文背包中没有可用的闲置符文，去秘境刷取或卸下其他灵兽的符文', 'info');
                  }}
                >
                  配装
                </Btn>
              )}
              <Btn
                size="xs"
                variant={inTeam ? 'ghost' : 'gold'}
                sfx={null}
                testId={`team-toggle-${m.id}`}
                onClick={() => toggle(m.id)}
              >
                {inTeam ? '下阵' : '上阵'}
              </Btn>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
