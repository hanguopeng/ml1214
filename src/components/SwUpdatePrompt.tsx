import { useSyncExternalStore } from 'react';
import { isSwUpdateReady, subscribeSwUpdate } from '../game/swUpdate';

/** 新版本 SW 激活后的非阻塞刷新提示（W4-4） */
export function SwUpdatePrompt() {
  const ready = useSyncExternalStore(subscribeSwUpdate, isSwUpdateReady, () => false);
  if (!ready) return null;
  return (
    <div className="sw-update-prompt" role="status" data-testid="sw-update-prompt">
      <span>发现新版本，刷新后生效</span>
      <button
        type="button"
        className="sw-update-btn"
        data-testid="sw-update-reload"
        onClick={() => window.location.reload()}
      >
        立即刷新
      </button>
    </div>
  );
}
