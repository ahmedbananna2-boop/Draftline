import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { appStore } from '../app/appStore.ts';
import type { Toast } from '../app/store.ts';
import { useApp } from '../app/useApp.ts';

function ToastItem({ toast }: { toast: Toast }) {
  const dismiss = appStore.getState().dismissToast;
  useEffect(() => {
    const timer = window.setTimeout(() => dismiss(toast.id), toast.action ? 7000 : 4200);
    return () => window.clearTimeout(timer);
  }, [dismiss, toast.action, toast.id]);

  const Icon = toast.tone === 'error' ? AlertTriangle : toast.tone === 'success' ? CheckCircle2 : Info;

  return (
    <div className={`toast toast--${toast.tone}`} role={toast.tone === 'error' ? 'alert' : 'status'}>
      <Icon size={17} aria-hidden="true" />
      <span className="toast-message">{toast.message}</span>
      {toast.action ? (
        <button
          type="button"
          className="toast-action"
          onClick={() => {
            toast.action?.run();
            dismiss(toast.id);
          }}
        >
          {toast.action.label}
        </button>
      ) : null}
      <button
        type="button"
        className="toast-close"
        onClick={() => dismiss(toast.id)}
        aria-label="Dismiss notification"
      >
        <X size={15} />
      </button>
    </div>
  );
}

export function ToastHost() {
  const toasts = useApp((state) => state.toasts);
  if (toasts.length === 0) return null;
  return createPortal(
    <div className="toast-host" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} />
      ))}
    </div>,
    document.body,
  );
}
