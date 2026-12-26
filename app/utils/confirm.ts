import i18next from 'i18next';
import { modals } from '@mantine/modals';

export function confirmAction(heading: string, message: string): Promise<boolean> {
  return new Promise((resolve) => {
    modals.openConfirmModal({
      title: heading,
      children: message,
      confirmProps: { color: 'red' },
      labels: { confirm: i18next.t('confirm.yes'), cancel: i18next.t('confirm.no') },
      onConfirm: () => resolve(true),
      onCancel: () => resolve(false),
    });
  });
}
