import { LANGUAGES, type LanguageCode } from '@shared/languages';

// Voice via the browser's Web Speech API — the PRD §7C fallback path; ElevenLabs plugs in later.
// Hinglish uses the Hindi (India) recogniser/voice, which handles Hindi-English mixing best.

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start(): void;
  stop(): void;
};

function speechLang(language: LanguageCode): string {
  return language === 'en' ? LANGUAGES.en.bcp47 : 'hi-IN';
}

export function canListen(): boolean {
  return typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);
}

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

/** Starts dictation; calls onText with the full transcript so far. Returns a stop function. */
export function listen(language: LanguageCode, onText: (text: string) => void, onEnd: () => void): () => void {
  const w = window as unknown as Record<string, new () => Recognition>;
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Ctor) {
    onEnd();
    return () => {};
  }
  const rec = new Ctor();
  rec.lang = speechLang(language);
  rec.interimResults = true;
  rec.continuous = true;
  rec.onresult = (e) => {
    onText(Array.from(e.results).map((r) => r[0]?.transcript ?? '').join(' '));
  };
  rec.onend = onEnd;
  rec.onerror = onEnd;
  rec.start();
  return () => rec.stop();
}

export function speak(text: string, language: LanguageCode) {
  if (!canSpeak()) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = speechLang(language);
  window.speechSynthesis.speak(u);
}

export function stopSpeaking() {
  if (canSpeak()) window.speechSynthesis.cancel();
}
