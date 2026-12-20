import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import hi from './locales/hi.json';
import mr from './locales/mr.json';
import { phase2Translations } from './phase2';
import { phase3Translations } from './phase3';
import { elevationTranslations } from './elevation';
import { redesignTranslations } from './redesign';
import { freshUiTranslations } from './freshUi';
import { SupportedLanguage } from '../types/ingredient';

const LANGUAGE_STORAGE_KEY = 'labelsense_language';

function getInitialLanguage(): SupportedLanguage {
  if (typeof window === 'undefined') return 'en';
  const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
  if (saved === 'en' || saved === 'hi' || saved === 'mr') {
    return saved;
  }
  return 'en';
}

function mergeLocale(
  base: Record<string, unknown>,
  ...extras: Record<string, unknown>[]
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...base };
  for (const extra of extras) {
    for (const [k, v] of Object.entries(extra)) {
      if (
        v &&
        typeof v === 'object' &&
        !Array.isArray(v) &&
        merged[k] &&
        typeof merged[k] === 'object'
      ) {
        merged[k] = {
          ...(merged[k] as Record<string, unknown>),
          ...(v as Record<string, unknown>),
        };
      } else {
        merged[k] = v;
      }
    }
  }
  return merged;
}

i18n.use(initReactI18next).init({
  resources: {
    en: {
      translation: mergeLocale(
        en,
        phase2Translations.en,
        phase3Translations.en,
        redesignTranslations.en,
        elevationTranslations.en,
        freshUiTranslations.en
      ),
    },
    hi: {
      translation: mergeLocale(
        hi,
        phase2Translations.hi,
        phase3Translations.hi,
        redesignTranslations.hi,
        elevationTranslations.hi,
        freshUiTranslations.hi
      ),
    },
    mr: {
      translation: mergeLocale(
        mr,
        phase2Translations.mr,
        phase3Translations.mr,
        redesignTranslations.mr,
        elevationTranslations.mr,
        freshUiTranslations.mr
      ),
    },
  },
  lng: getInitialLanguage(),
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

export function setAppLanguage(lang: SupportedLanguage): void {
  i18n.changeLanguage(lang);
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    document.documentElement.lang = lang;
  }
}

export default i18n;
