import i18next from 'i18next';
import ar from './locales/ar.json';

i18next.init({
  lng: 'ar',
  fallbackLng: 'ar',
  resources: {
    ar: {
      translation: ar,
    },
  },
});
