import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import type { LanguageCode } from '@shared/languages';
import { FEEDBACK_RATINGS, type FeedbackRequest, type FeedbackResponse } from '@shared/schemas/learn';
import { call, newIdempotencyKey } from '../lib/callable';
import { getLevelOffset, setLevelOffset } from '../lib/prefs';
import { ChatIcon } from './Icons';


/**
 * Always-visible feedback (PRD §11A.1, mentor spec §6). "Too complex / too simple" becomes a bounded
 * level adjustment applied to the next lesson; the learner is told what changed.
 */
export function FeedbackButton() {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [status, setStatus] = useState<{ kind: 'idle' | 'sending' | 'done' | 'error'; message?: string }>({ kind: 'idle' });

  async function send(rating: FeedbackRequest['rating']) {
    setStatus({ kind: 'sending' });
    const before = getLevelOffset();
    try {
      const res = await call<FeedbackRequest, FeedbackResponse>('submitFeedback', {
        idempotencyKey: newIdempotencyKey(),
        screen: location.pathname.slice(0, 40),
        rating,
        ...(text.trim() ? { text: text.trim() } : {}),
        language: i18n.language as LanguageCode,
        currentLevelOffset: before,
      });
      setLevelOffset(res.levelOffset);
      const key = !res.changed ? 'feedback.thanks' : res.levelOffset < before ? 'feedback.simpler' : 'feedback.harder';
      setStatus({ kind: 'done', message: t(key) });
      setText('');
    } catch {
      setStatus({ kind: 'error', message: t('errors.generic') });
    }
  }

  return (
    <>
      <button
        type="button"
        data-testid="feedback-button"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          setStatus({ kind: 'idle' });
        }}
        className="avatar"
        title={t('feedback.button')}
        aria-label={t('feedback.button')}
      >
        <ChatIcon />
      </button>
      {open && (
        <div role="dialog" aria-label={t('feedback.title')}
          className="card absolute top-16 end-3 z-20 flex w-[calc(100%-1.5rem)] flex-col gap-3">
          <h2 className="font-semibold">{t('feedback.title')}</h2>
          <div className="flex flex-wrap gap-2">
            {FEEDBACK_RATINGS.map((r) => (
              <button key={r} type="button" disabled={status.kind === 'sending'} onClick={() => void send(r)}
                className="rounded-full border border-line px-3 py-1.5 text-sm disabled:opacity-50">
                {t(`feedback.ratings.${r}`)}
              </button>
            ))}
          </div>
          <textarea className="field min-h-20 text-sm" maxLength={1000} value={text} placeholder={t('feedback.placeholder')}
            onChange={(e) => setText(e.target.value)} />
          {status.message && <p role="status" className="text-sm text-muted">{status.message}</p>}
        </div>
      )}
    </>
  );
}
