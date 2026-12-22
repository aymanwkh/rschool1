import { createRoot } from 'react-dom/client';
import { useEffect, useRef, type ReactNode } from 'react';
import './confirmation.css';

interface ConfirmationOptions {
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'default' | 'danger';
}

interface ConfirmationDialogProps extends ConfirmationOptions {
  onResolve: (confirmed: boolean) => void;
}

export function confirm({
  title,
  message,
  confirmLabel = 'موافق',
  cancelLabel = 'إلغاء',
  tone = 'default',
}: ConfirmationOptions): Promise<boolean> {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);

  return new Promise((resolve) => {
    const finish = (confirmed: boolean) => {
      root.unmount();
      container.remove();
      resolve(confirmed);
    };

    root.render(
      <ConfirmationDialog
        title={title}
        message={message}
        confirmLabel={confirmLabel}
        cancelLabel={cancelLabel}
        tone={tone}
        onResolve={finish}
      />,
    );
  });
}

function ConfirmationDialog({
  title,
  message,
  confirmLabel,
  cancelLabel,
  tone,
  onResolve,
}: ConfirmationDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="confirmation-dialog"
      aria-labelledby="confirmation-title"
      aria-describedby="confirmation-message"
      onCancel={(event) => {
        event.preventDefault();
        onResolve(false);
      }}
    >
      <h2 id="confirmation-title" className="confirmation-dialog__title">{title}</h2>
      <div id="confirmation-message" className="confirmation-dialog__message">{message}</div>
      <div className="confirmation-dialog__actions">
        <button
          type="button"
          className={`confirmation-dialog__confirm${tone === 'danger' ? ' confirmation-dialog__confirm--danger' : ''}`}
          autoFocus
          onClick={() => onResolve(true)}
        >
          {confirmLabel}
        </button>
        <button
          type="button"
          className="confirmation-dialog__cancel"
          onClick={() => onResolve(false)}
        >
          {cancelLabel}
        </button>
      </div>
    </dialog>
  );
}
