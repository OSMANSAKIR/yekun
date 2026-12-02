import { useEffect, type ReactNode } from 'react';
import { Button } from './ui';

/** Overlay dialog; Escape or a click outside closes it. */
export function Modal({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-20 grid place-items-center bg-brand-950/40 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={label} className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

/** A second, explicit step before an action that moves money or changes an account. */
export function ConfirmDialog({ title, children, confirmLabel = 'Onayla', danger = false, loading = false, onConfirm, onCancel }: {
  title: string;
  children: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal label={title} onClose={onCancel}>
      <h2 className="text-lg font-semibold text-brand-900">{title}</h2>
      <div className="mt-4 text-sm text-stone-600">{children}</div>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>Vazgeç</Button>
        <Button variant={danger ? 'danger' : 'accent'} loading={loading} onClick={onConfirm} autoFocus>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
