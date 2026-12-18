import { createContext, useCallback, useContext, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { Modal } from '../components/common/Modal.jsx';
import { Button } from '../components/common/Button.jsx';

const ConfirmContext = createContext(null);

function ConfirmDialog({ title, message, confirmText = 'Ya, lanjutkan', cancelText = 'Batal', tone = 'danger', requireText, onConfirm, onCancel }) {
  const [typed, setTyped] = useState('');
  const locked = Boolean(requireText) && typed.trim() !== requireText;
  return (
    <Modal
      open
      onClose={onCancel}
      title={title}
      size="sm"
      icon={tone === 'danger' ? TriangleAlert : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel}>
            {cancelText}
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm} disabled={locked} autoFocus={!requireText}>
            {confirmText}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
        {typeof message === 'string' ? <p>{message}</p> : message}
        {requireText && (
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Ketik <strong className="font-mono text-red-600 dark:text-red-400">{requireText}</strong> untuk konfirmasi
            </span>
            <input
              className="form-control font-mono"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              autoComplete="off"
              autoFocus
            />
          </label>
        )}
      </div>
    </Modal>
  );
}

/** Dialog konfirmasi berbasis Promise: `const ok = await confirm({...})`. */
export function ConfirmProvider({ children }) {
  const [request, setRequest] = useState(null);

  const confirm = useCallback(
    (options) =>
      new Promise((resolve) => {
        setRequest({ options, resolve });
      }),
    [],
  );

  const close = (result) => {
    request?.resolve(result);
    setRequest(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {request && <ConfirmDialog {...request.options} onConfirm={() => close(true)} onCancel={() => close(false)} />}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const context = useContext(ConfirmContext);
  if (!context) throw new Error('useConfirm harus dipakai di dalam ConfirmProvider.');
  return context;
}
