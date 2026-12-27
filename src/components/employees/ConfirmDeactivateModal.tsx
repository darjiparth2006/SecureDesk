import { AlertTriangle } from 'lucide-react';
import { Button, Modal } from '../ui';

export interface ConfirmDeactivateModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description: string;
  warningText?: string | null;
  confirmLabel: string;
  isLoading?: boolean;
  error?: string | null;
  onConfirm: () => void;
}

export function ConfirmDeactivateModal({
  isOpen,
  onClose,
  title,
  description,
  warningText,
  confirmLabel,
  isLoading = false,
  error,
  onConfirm,
}: ConfirmDeactivateModalProps) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} maxWidth="sm">
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400">
            <AlertTriangle className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{description}</p>
        </div>

        {warningText ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
            {warningText}
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            {error}
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant="danger" onClick={onConfirm} isLoading={isLoading}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
