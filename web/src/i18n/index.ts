import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { LANGUAGES, isLanguageCode, languageFromLocale, type LanguageCode } from '@shared/languages';
import en from './locales/en.json';
import hi from './locales/hi.json';
import hinglish from './locales/hinglish.json';

export const resources = {
  en: { translation: en },
  hi: { translation: hi },
  hinglish: { translation: hinglish },
} as const;

const STORAGE_KEY = 'metafor.uiLanguage';

function readStoredLanguage(): LanguageCode | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return isLanguageCode(value) ? value : null;
  } catch {
    return null;
  }
}

export function initialLanguage(): LanguageCode {
  const browser = typeof navigator === 'undefined' ? undefined : navigator.language;
  return readStoredLanguage() ?? languageFromLocale(browser);
}

/** Keep <html lang> in sync so screen readers, fonts and line-breaking follow the chosen language. */
function applyDocumentLanguage(code: LanguageCode) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = LANGUAGES[code].bcp47;
  document.documentElement.dataset.script = LANGUAGES[code].defaultScript;
}

export async function setLanguage(code: LanguageCode) {
  try {
    localStorage.setItem(STORAGE_KEY, code);
  } catch {
    // Storage can be unavailable (private mode); the in-memory language still applies.
  }
  applyDocumentLanguage(code);
  await i18n.changeLanguage(code);
}

const lng = initialLanguage();
void i18n.use(initReactI18next).init({
  resources,
  lng,
  // Hinglish falls back to English (same script) rather than Devanagari Hindi.
  fallbackLng: { hinglish: ['en'], hi: ['en'], default: ['en'] },
  interpolation: { escapeValue: false },
  returnNull: false,
});
applyDocumentLanguage(lng);

export default i18n;
