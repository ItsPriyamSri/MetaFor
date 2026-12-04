import { useTranslation } from 'react-i18next';
import { LANGUAGE_CODES, LANGUAGES, isLanguageCode } from '@shared/languages';
import { setLanguage } from '../i18n';

/** Compact language picker for the game header (fits 360 px phones). */
export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  return (
    <select
      className="chip py-1 text-sm"
      aria-label={t('language.label')}
      value={i18n.language}
      onChange={(e) => {
        if (isLanguageCode(e.target.value)) void setLanguage(e.target.value);
      }}
    >
      {LANGUAGE_CODES.map((code) => (
        <option key={code} value={code} lang={LANGUAGES[code].bcp47}>
          {LANGUAGES[code].nativeName}
        </option>
      ))}
    </select>
  );
}
