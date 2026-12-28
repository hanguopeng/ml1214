import { useRef, useState } from 'react';
import { Btn, Icon, Modal, Toggle } from '../components/ui';
import { teamPower, useGame } from '../game/store';
import {
  cloudConnect,
  cloudDownload,
  cloudLeaderboard,
  cloudSubmitScore,
  cloudToken,
  cloudUpload,
  type CloudBoard,
  type CloudEntry,
} from '../game/cloud';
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
  const tower = useGame((s) => s.tower);
  const weekly = useGame((s) => s.weekly);
  const fileRef = useRef<HTMLInputElement>(null);
  const [careerOpen, setCareerOpen] = useState(false);
  const [cloudMsg, setCloudMsg] = useState('未连接云端（点击「连接云端」；未部署后端时不影响单机与离线游玩）');
  const [cloudBusy, setCloudBusy] = useState(false);
  const [lbBoard, setLbBoard] = useState<CloudBoard>('tower');
  const [lbEntries, setLbEntries] = useState<CloudEntry[]>([]);
  const [lbSeason, setLbSeason] = useState('');
  const [lbMsg, setLbMsg] = useState('');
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

  const cloudErrText = (code: string) =>
    code === 'network'
      ? '无法连接云端（未部署后端或网络不可用）'
      : code === 'unauthorized'
        ? '请先点击「连接云端」'
        : code === 'not_found'
          ? '云端暂无存档，请先上传'
          : code === 'conflict'
            ? '云端存档已更新（版本冲突）'
            : code === 'invalid_save'
              ? '存档格式无效'
              : code === 'unavailable'
                ? '云端服务不可用'
                : `云端操作失败（${code}）`;

  const handleCloudConnect = async () => {
    setCloudBusy(true);
    const r = await cloudConnect();
    setCloudBusy(false);
    if (r.ok) {
      setCloudMsg(`已连接云端：${r.name ?? player.name}（账号 #${r.userId ?? '?'}），可上传 / 恢复存档与提交排行榜`);
      toast('已连接云端', 'success');
    } else {
      setCloudMsg(cloudErrText(r.error ?? 'network'));
    }
  };

  const handleCloudUpload = async (force = false) => {
    if (!cloudToken()) {
      setCloudMsg('请先点击「连接云端」');
      return;
    }
    setCloudBusy(true);
    const r = await cloudUpload(force);
    setCloudBusy(false);
    if (r.ok) {
      setCloudMsg(`已上传存档（云端版本 ${r.revision}）`);
      toast('存档已上传云端', 'success');
    } else if ('revision' in r) {
      setCloudMsg(`云端已有更新的存档（版本 ${r.revision}）`);
      openConfirm({
        title: '云端存档冲突',
        message: `云端已有版本 ${r.revision} 的存档（可能来自其他设备）。要用本机当前进度覆盖云端吗？`,
        confirmLabel: '用本机覆盖云端',
        danger: true,
        onConfirm: () => {
          void (async () => {
            const r2 = await cloudUpload(true);
            if (r2.ok) {
              setCloudMsg(`已用本机存档覆盖云端（云端版本 ${r2.revision}）`);
              toast('已覆盖云端存档', 'success');
            } else {
              setCloudMsg(cloudErrText(r2.error));
            }
          })();
        },
      });
    } else {
      setCloudMsg(cloudErrText(r.error));
    }
  };

  const handleCloudDownload = () => {
    if (!cloudToken()) {
      setCloudMsg('请先点击「连接云端」');
      return;
    }
    openConfirm({
      title: '从云端恢复',
      message: '将用云端存档覆盖本机当前进度（本机存档会先自动备份）。确定恢复吗？',
      confirmLabel: '恢复云端存档',
      onConfirm: () => {
        void (async () => {
          const r = await cloudDownload();
          if (r.ok) {
            setCloudMsg(`已从云端恢复（云端版本 ${r.revision}）`);
            toast('已从云端恢复存档', 'success');
          } else {
            setCloudMsg(cloudErrText(r.error));
          }
        })();
      },
    });
  };

  const handleLoadBoard = async (board: CloudBoard) => {
    setLbBoard(board);
    setLbEntries([]);
    setLbMsg('读取排行榜中…');
    const r = await cloudLeaderboard(board);
    if (r.ok) {
      setLbEntries(r.entries);
      setLbSeason(r.season ?? '');
      setLbMsg(r.entries.length === 0 ? '该榜单本周暂无成绩，快来抢占榜首' : `赛季 ${r.season ?? '-'} · 前 ${r.entries.length} 名`);
    } else {
      setLbMsg('排行榜暂不可用（未连接云端或网络不可用）');
    }
  };

  const handleSubmitScore = async () => {
    if (!cloudToken()) {
      setLbMsg('提交成绩前请先点击「连接云端」');
      return;
    }
    const st = useGame.getState();
    const score =
      lbBoard === 'tower' ? st.tower.bestFloor : lbBoard === 'weekly' ? st.weekly.bestScore : teamPower(st);
    const meta =
      lbBoard === 'tower'
        ? { floor: st.tower.bestFloor }
        : lbBoard === 'weekly'
          ? { score: st.weekly.bestScore }
          : { power: Math.round(score) };
    const r = await cloudSubmitScore(lbBoard, score, meta);
    if (r.ok) {
      setLbMsg(`已提交：最佳 ${r.best ?? score}，当前第 ${r.rank ?? '?'} 名`);
      void handleLoadBoard(lbBoard);
    } else {
      setLbMsg(cloudErrText(r.error ?? 'network'));
    }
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

      <div className="cloud-box mt10" data-testid="cloud-section">
        <div className="section-head">
          <span className="row gap6">
            <Icon name="star" size={16} />
            <span>云存档与排行榜（测试版）</span>
          </span>
        </div>
        <div className="fs10 t-dim mb4" data-testid="cloud-status">
          {cloudMsg}
        </div>
        <div className="row gap4 mb4">
          <Btn size="xs" variant="blue" testId="cloud-connect" disabled={cloudBusy} onClick={() => void handleCloudConnect()}>
            连接云端
          </Btn>
          <Btn size="xs" variant="gold" testId="cloud-upload" disabled={cloudBusy} onClick={() => void handleCloudUpload(false)}>
            上传存档
          </Btn>
          <Btn size="xs" variant="ghost" testId="cloud-download" disabled={cloudBusy} onClick={handleCloudDownload}>
            从云端恢复
          </Btn>
        </div>
        <div className="row gap4 mb4">
          {(['tower', 'weekly', 'power'] as CloudBoard[]).map((b) => (
            <Btn
              key={b}
              size="xs"
              variant={lbBoard === b ? 'gold' : 'ghost'}
              sfx={null}
              testId={`lb-tab-${b}`}
              onClick={() => void handleLoadBoard(b)}
            >
              {b === 'tower' ? '星塔榜' : b === 'weekly' ? '周常榜' : '战力榜'}
            </Btn>
          ))}
          <Btn size="xs" variant="blue" testId="lb-submit" onClick={() => void handleSubmitScore()}>
            提交我的成绩
          </Btn>
        </div>
        <div className="fs10 t-dim" data-testid="lb-info">
          {lbMsg || '点击榜单查看本周排名（公开只读，无需登录）'}
          {lbSeason ? ` · 赛季 ${lbSeason}` : ''}
        </div>
        {lbEntries.length > 0 && (
          <div className="lb-list" data-testid="lb-list">
            {lbEntries.map((e) => (
              <div key={e.userId} className="lb-row">
                <span className="t-gold">#{e.rank}</span>
                <span className="grow">{e.name}</span>
                <span className="t-gold">{e.score}</span>
              </div>
            ))}
          </div>
        )}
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
