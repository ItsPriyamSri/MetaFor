import en from './locales/en.json';
import hi from './locales/hi.json';
import hinglish from './locales/hinglish.json';

// TC0.4.1 — every key must exist in every language, and no value may be empty.
function flatten(obj: Record<string, unknown>, prefix = ''): Record<string, string> {
  return Object.entries(obj).reduce<Record<string, string>>((acc, [key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object') Object.assign(acc, flatten(value as Record<string, unknown>, path));
    else acc[path] = String(value);
    return acc;
  }, {});
}

const locales = { en: flatten(en), hi: flatten(hi), hinglish: flatten(hinglish) };

describe('locale files', () => {
  const allKeys = new Set(Object.values(locales).flatMap((l) => Object.keys(l)));

  it.each(Object.entries(locales))('%s has every key', (_, strings) => {
    const missing = [...allKeys].filter((k) => !(k in strings));
    expect(missing).toEqual([]);
  });

  it.each(Object.entries(locales))('%s has no empty values', (_, strings) => {
    const empty = Object.entries(strings).filter(([, v]) => v.trim() === '');
    expect(empty).toEqual([]);
  });

  it('Hindi strings are written in Devanagari (except brand name)', () => {
    const latinOnly = Object.entries(locales.hi).filter(
      ([key, value]) => key !== 'app.name' && !/[ऀ-ॿ]/.test(value),
    );
    expect(latinOnly).toEqual([]);
  });

  it('Hinglish strings are written in Roman script', () => {
    const devanagari = Object.entries(locales.hinglish).filter(([, v]) => /[ऀ-ॿ]/.test(v));
    expect(devanagari).toEqual([]);
  });
});
