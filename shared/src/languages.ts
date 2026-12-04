// Single source of truth for supported languages (PRD §7A.1). Used by web and functions.
export const LANGUAGE_CODES = ['hi', 'en', 'hinglish'] as const;
export type LanguageCode = (typeof LANGUAGE_CODES)[number];

export type Script = 'Deva' | 'Latn';

export interface LanguageInfo {
  code: LanguageCode;
  /** BCP-47 tag for <html lang> and Intl APIs. */
  bcp47: string;
  defaultScript: Script;
  /** Name of the language written in itself, shown in the picker. */
  nativeName: string;
}

export const LANGUAGES: Record<LanguageCode, LanguageInfo> = {
  hi: { code: 'hi', bcp47: 'hi-IN', defaultScript: 'Deva', nativeName: 'हिन्दी' },
  en: { code: 'en', bcp47: 'en-IN', defaultScript: 'Latn', nativeName: 'English' },
  hinglish: { code: 'hinglish', bcp47: 'hi-Latn-IN', defaultScript: 'Latn', nativeName: 'Hinglish' },
};

export const DEFAULT_LANGUAGE: LanguageCode = 'en';

export function isLanguageCode(value: unknown): value is LanguageCode {
  return typeof value === 'string' && (LANGUAGE_CODES as readonly string[]).includes(value);
}

/** Map a browser locale (e.g. "hi-IN", "en-GB") to a supported language. */
export function languageFromLocale(locale: string | undefined): LanguageCode {
  const tag = (locale ?? '').toLowerCase();
  if (tag.startsWith('hi')) return 'hi';
  if (tag.startsWith('en')) return 'en';
  return DEFAULT_LANGUAGE;
}
