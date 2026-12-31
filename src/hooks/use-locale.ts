import { useTranslation } from 'react-i18next';

export interface AppLocaleInfo {
  locale: 'en' | 'vi';
  localeTag: 'en-US' | 'vi-VN';
  isVi: boolean;
}

export function useLocale(): AppLocaleInfo {
  const { i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || 'vi').toLowerCase().startsWith('en');
  return isEn
    ? { locale: 'en', localeTag: 'en-US', isVi: false }
    : { locale: 'vi', localeTag: 'vi-VN', isVi: true };
}
