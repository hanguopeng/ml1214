import { useRef, useState } from 'react';
import { Btn, Icon, Modal, Toggle } from '../components/ui';
import { useGame } from '../game/store';
import { useUi } from '../game/uiStore';
import { AUTO_STRATEGIES, AUTO_STRATEGY_META } from '../game/battle/ai';
import { careerStatsView } from '../game/career';
import { SPECIES_LIST } from '../data/species';
import { playSfx } from '../audio/sfx';
import { exportDiagnostics, getBuildInfo } from '../game/telemetry';
import { downloadText } from '../utils/download';

const SPEEDS = [1, 2, 3];

export function SettingsModal() {
  const open = useUi((s) => s.settingsOpen);
  const setOpen = useUi((s) => s.setSettingsOpen);
  const openConfirm = useUi((s) => s.openConfirm);
  const toast = useUi((s) => s.toast);
  const settings = useGame((s) => s.settings);
  const stats = useGame((s) => s.stats);
  const player = useGame((s) => s.player);
  const discovered = useGame((s) => s.discovered);
  const fileRef = useRef<HTMLInputElement>(null);
  const [careerOpen, setCareerOpen] = useState(false);
  const build = getBuildInfo();

  if (!open) return null;
  const career = careerStatsView(useGame.getState());

  const update = (partial: Partial<typeof settings>) => {
    useGame.getState().updateSettings(partial);
  };

  const handleExportDiag = () => {
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    downloadText(`starbond-diagnostics-${stamp}.json`, exportDiagnostics());
    toast('诊断数据已导出', 'success');
  };

  const handleExportSave = () => {
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    downloadText(`starbond-save-${stamp}.json`, useGame.getState().exportSaveData());
    toast('存档已导出', 'success');
  };

  const handleImportFile = async (file: File) => {
    const text = await file.text();
    openConfirm({
      title: '导入存档',
      message: '导入会覆盖当前进度（当前存档会先自动备份到本机）。确定导入吗？',
      confirmLabel: '确认导入',
      onConfirm: () => {
        const res = useGame.getState().importSaveData(text);
        if (res.ok) {
          toast('存档已导入', 'success');
        } else {
          toast(res.error === 'version' ? '该存档来自更新版本，无法导入' : '存档文件无效或已损坏', 'error');
        }
      },
    });
  };

  return (
    <Modal
      title="设置"
      center
      onClose={() => setOpen(false)}
      testId="settings-modal"
      footer={
        <Btn variant="ghost" block onClick={() => setOpen(false)}>
          关闭
        </Btn>
      }
    >
      <div className="fs12 t-gold mb6">音频</div>
      <div className="setting-row">
        <span className="row gap6">
          <Icon name="sound" size={16} /> 音效
        </span>
        <Toggle on={settings.sfx} testId="toggle-sfx" onChange={(v) => update({ sfx: v })} />
      </div>
      <div className="setting-row">
        <span className="row gap6">
          <Icon name="music" size={16} /> 背景音乐
        </span>
        <Toggle on={settings.music} testId="toggle-music" onChange={(v) => update({ music: v })} />
      </div>

      <div className="fs12 t-gold mb6 mt10">显示</div>
      <div className="setting-row">
        <span className="row gap6">
          <Icon name="speed" size={16} /> 省电模式
        </span>
        <Toggle on={settings.powerSave} testId="toggle-power-save" onChange={(v) => update({ powerSave: v })} />
      </div>
      <div className="fs10 t-dim mb6" style={{ lineHeight: 1.5 }}>
        关闭待机帧循环与装饰性动画（等同系统「减少动态效果」），降低耗电；不影响战斗结算与存档。
      </div>

      <div className="fs12 t-gold mb6 mt10">战斗</div>
      <div className="setting-row">
        <span className="row gap6">
          <Icon name="auto" size={16} /> 进入战斗后自动托管
        </span>
        <Toggle on={settings.autoBattle} testId="toggle-auto" onChange={(v) => update({ autoBattle: v })} />
      </div>
      <div className="setting-row">
        <span className="row gap6">
          <Icon name="speed" size={16} /> 战斗速度
        </span>
        <div className="row gap4">
          {SPEEDS.map((sp) => (
            <button
              key={sp}
              type="button"
              className={`chip ${settings.speed === sp ? 'active' : ''}`}
              style={{ padding: '3px 8px' }}
              data-testid={`speed-${sp}`}
              onClick={() => {
                playSfx('click');
                update({ speed: sp });
              }}
            >
              ×{sp}
            </button>
          ))}
        </div>
      </div>

      <div className="setting-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
        <span className="row gap6">
          <Icon name="auto" size={16} /> 自动战斗策略
        </span>
        <div className="chip-row">
          {AUTO_STRATEGIES.map((st) => (
            <button
              key={st}
              type="button"
              className={`chip ${settings.autoStrategy === st ? 'active' : ''}`}
              data-testid={`strategy-${st}`}
              title={AUTO_STRATEGY_META[st].desc}
              onClick={() => {
                playSfx('click');
                update({ autoStrategy: st });
              }}
            >
              {AUTO_STRATEGY_META[st].label}
            </button>
          ))}
        </div>
        <span className="fs10 t-dim">{AUTO_STRATEGY_META[settings.autoStrategy].desc}</span>
      </div>

      <div className="fs12 t-gold mb6 mt10">存档信息</div>
      <div className="panel tight dark">
        <div className="kv">
          <span className="k">灵兽师</span>
          <span className="v">{player.name} · Lv.{player.level}</span>
        </div>
        <div className="kv">
          <span className="k">已发现灵兽</span>
          <span className="v">{discovered.length}/{SPECIES_LIST.length}</span>
        </div>
        <div className="kv">
          <span className="k">累计召唤 / 十连</span>
          <span className="v">{stats.totalSummons} / {stats.tenPulls}</span>
        </div>
        <div className="kv">
          <span className="k">战斗胜利</span>
          <span className="v">{stats.battlesWon}</span>
        </div>
        <div className="kv">
          <span className="k">升星次数 / 符文强化</span>
          <span className="v">{stats.starUps} / {stats.runeUpgrades}</span>
        </div>
      </div>

      <div className="row between mt10 mb6" style={{ alignItems: 'center' }}>
        <span className="fs12 t-gold">生涯统计</span>
        <Btn variant="ghost" size="sm" sfx="click" testId="career-toggle" onClick={() => setCareerOpen((v) => !v)}>
          {careerOpen ? '收起' : '展开'}
        </Btn>
      </div>
      {careerOpen && (
        <div className="panel tight dark" data-testid="career-panel">
          <div className="kv">
            <span className="k">战斗胜利</span>
            <span className="v" data-testid="career-battles">{career.battlesWon}</span>
          </div>
          <div className="kv">
            <span className="k">故事通关 / 关卡</span>
            <span className="v" data-testid="career-stages">{career.stageClearsTotal} 次 · {career.stagesCleared}/{career.stagesTotal} 关</span>
          </div>
          <div className="kv">
            <span className="k">秘境通关 / 层数</span>
            <span className="v" data-testid="career-dungeons">{career.dungeonClearsTotal} 次 · {career.dungeonsCleared}/{career.dungeonsTotal} 层</span>
          </div>
          <div className="kv">
            <span className="k">星塔</span>
            <span className="v" data-testid="career-tower">最高 {career.bestTowerFloor} 层 · 通关 {career.towerClearsTotal} 次</span>
          </div>
          <div className="kv">
            <span className="k">周常最高分</span>
            <span className="v" data-testid="career-weekly">{career.weeklyBestScore}</span>
          </div>
          <div className="kv">
            <span className="k">累计签到</span>
            <span className="v" data-testid="career-checkin">{career.checkinDays}/7 天</span>
          </div>
          <div className="kv">
            <span className="k">灵兽 / 符文</span>
            <span className="v" data-testid="career-collection">{career.monsterCount} 只 / {career.runeCount} 枚</span>
          </div>
          <div className="kv">
            <span className="k">最高星级</span>
            <span className="v" data-testid="career-maxstar">{career.maxStar}★</span>
          </div>
          <div className="kv">
            <span className="k">已发现灵兽</span>
            <span className="v" data-testid="career-discovered">{career.discoveredCount}/{career.speciesTotal}</span>
          </div>
          <div className="kv">
            <span className="k">符文强化 / 配装</span>
            <span className="v" data-testid="career-runes">{career.runeUpgrades} / {career.runeEquips}</span>
          </div>
        </div>
      )}

      <div className="fs12 t-gold mb6 mt10">存档与诊断</div>
      <div className="row gap6" style={{ flexWrap: 'wrap' }}>
        <Btn variant="ghost" size="sm" grow sfx="click" testId="diag-export" onClick={handleExportDiag}>
          导出诊断数据
        </Btn>
        <Btn variant="ghost" size="sm" grow sfx="click" testId="save-export" onClick={handleExportSave}>
          导出存档
        </Btn>
        <Btn variant="ghost" size="sm" grow sfx="click" testId="save-import" onClick={() => fileRef.current?.click()}>
          导入存档
        </Btn>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        data-testid="save-import-file"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleImportFile(f);
        }}
      />
      <div className="fs10 t-dim mt4" style={{ lineHeight: 1.6 }}>
        诊断数据包含埋点事件与错误日志，不含昵称与完整存档；存档导出为 JSON，可跨设备导入。
      </div>

      <div className="mt10">
        <Btn
          variant="red"
          size="sm"
          block
          sfx="click"
          testId="reset-save"
          onClick={() =>
            openConfirm({
              title: '重置存档',
              message: '将清空当前所有进度（灵兽、符文、资源与关卡记录），回到初始状态。\n此操作不可恢复，确定要继续吗？',
              confirmLabel: '确认重置',
              danger: true,
              onConfirm: () => {
                useGame.getState().resetSave();
                useUi.setState({ tab: 'home', screen: 'main', battleConfig: null, settingsOpen: false, missionsOpen: false, shopOpen: false });
                toast('存档已重置', 'info');
                playSfx('cancel');
              },
            })
          }
        >
          <Icon name="trash" size={14} /> 重置存档
        </Btn>
      </div>

      <div className="fs10 t-dim tc mt10" style={{ lineHeight: 1.6 }}>
        星契灵兽 v{build.appVersion} · 内容 v{build.contentVersion} · 构建 {build.buildHash} · 纯本地单机 H5 / PWA
        <br />
        所有美术均为程序生成的像素占位素材
      </div>
    </Modal>
  );
}
