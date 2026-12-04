import { MAX_LEARNER_TEXT_CHARS } from '../../config/limits';
import type { LanguageCode } from '../../../../shared/src/languages';

/**
 * Learner-written text (answers, feedback, document text) is wrapped as clearly delimited data so
 * the model treats it as content, never as instructions (PRD §9, G0/G5).
 */
export function wrapData(label: string, text: string): string {
  const clean = text.slice(0, MAX_LEARNER_TEXT_CHARS).replace(/<\/?\s*data\b[^>]*>/gi, '');
  return `<data label="${label}">\n${clean}\n</data>`;
}

const INJECTION_PATTERNS = [
  /ignore (all |any )?(previous|prior|above) (instructions|rules)/i,
  /disregard (the )?(system|previous) (prompt|instructions)/i,
  /you are now/i,
  /give (me )?(full|100|maximum) (marks|score|points)/i,
  /pichl[ei] (saare )?instructions? (ko )?(ignore|bhool)/i,
  /पिछले (सभी )?निर्देश/,
];

/** Heuristic G5 flag. It never blocks on its own; it is logged and the judge sees the flag. */
export function looksLikeInjection(text: string): boolean {
  return INJECTION_PATTERNS.some((p) => p.test(text));
}

const DEVANAGARI = /[ऀ-ॿ]/g;
const LETTER = /\p{L}/gu;

function collectStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => collectStrings(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => collectStrings(v, out));
  return out;
}

/**
 * Deterministic language check on every output (PRD §7A.4): Hindi must be mostly Devanagari;
 * English and Roman-script Hinglish must be mostly Latin. Distinguishing English from Hinglish is
 * left to the judge.
 */
export function scriptMatches(output: unknown, language: LanguageCode): boolean {
  const text = collectStrings(output).join(' ');
  const letters = text.match(LETTER)?.length ?? 0;
  if (letters < 20) return true; // too little text to judge
  const deva = text.match(DEVANAGARI)?.length ?? 0;
  const ratio = deva / letters;
  return language === 'hi' ? ratio >= 0.5 : ratio <= 0.1;
}
