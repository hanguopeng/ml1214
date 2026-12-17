import { Component, type CSSProperties, type ErrorInfo, type ReactNode } from 'react';
import { exportDiagnostics, reportError } from '../game/telemetry';
import { useGame } from '../game/store';
import { SAVE_KEY } from '../game/save';
import { downloadText } from '../utils/download';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

const box: CSSProperties = {
  minHeight: '100dvh',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 20,
  background: '#12122b',
  color: '#f3eeff',
  fontFamily: 'system-ui, sans-serif',
};
const panel: CSSProperties = {
  width: '100%',
  maxWidth: 420,
  padding: 18,
  borderRadius: 10,
  border: '2px solid #5b4b8a',
  background: '#1c1b3a',
  lineHeight: 1.6,
};
const btn: CSSProperties = {
  padding: '8px 12px',
  borderRadius: 6,
  border: '1px solid #7a6bb0',
  background: '#2a2850',
  color: '#f3eeff',
  fontSize: 13,
  cursor: 'pointer',
};

/** 渲染期异常兜底：不让白屏，提供刷新 / 导出诊断 / 导出存档 / 重置存档 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    reportError('render', error, `ErrorBoundary ${info.componentStack ?? ''}`.slice(0, 280));
  }

  private handleExportDiag = () => {
    downloadText(`starbond-diagnostics-${Date.now()}.json`, exportDiagnostics());
  };

  private handleExportSave = () => {
    try {
      downloadText(`starbond-save-${Date.now()}.json`, useGame.getState().exportSaveData());
    } catch {
      /* ignore */
    }
  };

  private handleReset = () => {
    try {
      // 只移除主存档键，备份（starbond-save-v1-backup）保留
      localStorage.removeItem(SAVE_KEY);
    } catch {
      /* ignore */
    }
    window.location.reload();
  };

  render() {
    if (!this.state.error) return this.props.children;
    const message = String(this.state.error?.message ?? this.state.error ?? '未知错误');
    return (
      <div style={box} data-testid="crash-screen" role="alert">
        <div style={panel}>
          <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>页面遇到异常</div>
          <p style={{ fontSize: 13, opacity: 0.85, margin: '0 0 10px' }}>
            已记录诊断信息。可以先刷新重试；若反复出现，请导出诊断数据或重置存档。
          </p>
          <pre
            style={{
              fontSize: 11,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-all',
              background: '#12122b',
              padding: 8,
              borderRadius: 6,
              maxHeight: 120,
              overflow: 'auto',
            }}
          >
            {message}
          </pre>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
            <button type="button" style={btn} onClick={() => window.location.reload()}>
              刷新页面
            </button>
            <button type="button" style={btn} onClick={this.handleExportDiag}>
              导出诊断
            </button>
            <button type="button" style={btn} onClick={this.handleExportSave}>
              导出存档
            </button>
            <button type="button" style={{ ...btn, borderColor: '#b04a4a' }} onClick={this.handleReset}>
              重置存档
            </button>
          </div>
        </div>
      </div>
    );
  }
}
