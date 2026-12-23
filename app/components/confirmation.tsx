import { createRoot } from 'react-dom/client';
import type { ReactNode } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '~/components/ui/alert-dialog';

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
    let resolved = false;
    const finish = (confirmed: boolean) => {
      if (resolved) return;
      resolved = true;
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
  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open) onResolve(false);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{message}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            variant={tone === 'danger' ? 'destructive' : 'default'}
            onClick={() => onResolve(true)}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
