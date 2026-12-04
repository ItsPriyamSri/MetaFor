import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Hero, Villain } from './game/Characters';

/** App logo: a cloud carrying a glowing bulb — "an idea that clicks" — over the wordmark. */
export function Logo({ size = 120 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label="Metafor">
      <circle cx="60" cy="60" r="56" fill="#ffcf3a" stroke="#111" strokeWidth="5" />
      <path d="M28 74 Q22 74 22 66 Q22 56 34 57 Q36 42 52 44 Q60 32 74 40 Q90 40 90 56 Q100 58 98 68 Q97 76 88 76 Z"
        fill="#fff" stroke="#111" strokeWidth="5" strokeLinejoin="round" />
      <circle cx="60" cy="58" r="11" fill="#7fd3ff" stroke="#111" strokeWidth="4" className="wizard-orb" />
      <path d="M54 84 L66 84 M56 92 L64 92" stroke="#111" strokeWidth="5" strokeLinecap="round" />
      <path d="M60 30 L60 22 M84 34 L90 28 M36 34 L30 28" stroke="#111" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Splash before the app starts (user brief): logo, a 5-second loading bar, and the hero knocking
 * down villains one by one underneath.
 */
export function Splash({ durationMs = 5000, onDone }: { durationMs?: number; onDone: () => void }) {
  const { t } = useTranslation();
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (durationMs <= 0) {
      onDone();
      return;
    }
    const started = performance.now();
    let frame = 0;
    const tick = () => {
      const p = Math.min(1, (performance.now() - started) / durationMs);
      setProgress(p);
      if (p < 1) frame = requestAnimationFrame(tick);
      else onDone();
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [durationMs, onDone]);

  const defeated = Math.floor(progress * 4); // villains fall at 25%, 50%, 75%
  return (
    <section className="splash" aria-busy="true" aria-label={t('splash.loading')}>
      <div className="splash-logo">
        <Logo />
        <h1 className="text-5xl">{t('app.name')}</h1>
        <p className="text-lg">{t('app.tagline')}</p>
      </div>
      <div className="splash-battle" aria-hidden>
        <Hero pose={progress >= 1 ? 'cheer' : 'attack'} size={70} />
        {[0, 1, 2].map((i) => (
          <Villain key={i} variant={i} size={54} defeated={i < defeated} />
        ))}
      </div>
      <div className="w-full max-w-72">
        <div className="xp" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
          <span style={{ width: `${progress * 100}%` }} />
        </div>
        <p className="muted mt-1 text-center text-sm">{t('splash.loading')} {Math.round(progress * 100)}%</p>
      </div>
    </section>
  );
}
