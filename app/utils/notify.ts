// app/utils/notify.ts
import i18next from 'i18next';
import { notifications } from '@mantine/notifications';

export const notify = {
  success: (message: string, title?: string) => {
    notifications.show({
      title: title ?? i18next.t('notify.successTitle'),
      message,
      color: 'teal',
      autoClose: 4000,
    });
  },

  error: (message: string, title?: string) => {
    notifications.show({
      title: title ?? i18next.t('notify.errorTitle'),
      message,
      color: 'red',
      autoClose: 6000,
    });
  },

  info: (message: string, title?: string) => {
    notifications.show({
      title: title ?? i18next.t('notify.infoTitle'),
      message,
      color: 'blue',
    });
  },
};
