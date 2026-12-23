import { Btn, Modal, Icon } from './ui';
import { useUi } from '../game/uiStore';
import { playSfx } from '../audio/sfxBridge';

export function ToastHost() {
  const toasts = useUi((s) => s.toasts);
  if (toasts.length === 0) return null;
  return (
    <div className="toasts">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`} data-testid="toast">
          {t.text}
        </div>
      ))}
    </div>
  );
}

export function ConfirmHost() {
  const confirm = useUi((s) => s.confirm);
  const closeConfirm = useUi((s) => s.closeConfirm);
  if (!confirm) return null;
  const handleCancel = () => {
    playSfx('cancel');
    closeConfirm();
  };
  return (
    <Modal
      title={confirm.title}
      center
      onClose={closeConfirm}
      testId="confirm-dialog"
      footer={
        <>
          <Btn variant="ghost" grow onClick={handleCancel}>
            {confirm.cancelLabel ?? '取消'}
          </Btn>
          <Btn
            variant={confirm.danger ? 'red' : 'gold'}
            grow
            sfx="confirm"
            testId="confirm-ok"
            onClick={() => {
              const fn = confirm.onConfirm;
              closeConfirm();
              fn();
            }}
          >
            {confirm.confirmLabel ?? '确定'}
          </Btn>
        </>
      }
    >
      <div className="row gap8" style={{ alignItems: 'flex-start' }}>
        <Icon name={confirm.danger ? 'info' : 'info'} size={22} style={{ flexShrink: 0, marginTop: 1 }} />
        <div className="fs13 lh15" style={{ whiteSpace: 'pre-line' }}>
          {confirm.message}
        </div>
      </div>
    </Modal>
  );
}
