import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { api, errorKeyOf } from '../lib/flowApi';
import { LoadingState } from '../components/States';
import { useGameScene } from '../lib/game';

const SCOPES = ['single', 'whole'] as const;

/** Module 2 (Input): topic + scope. The server checks the topic and builds the plan. */
export function NewTopic() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  // Revision from the mind map: the topic comes pre-filled.
  const revise = (location.state as { revise?: { topic: string } } | null)?.revise;
  const [topic, setTopic] = useState(revise?.topic ?? '');
  const [scope, setScope] = useState<'single' | 'whole'>('single');
  const [state, setState] = useState<{ kind: 'idle' | 'loading' | 'rejected' | 'error'; reason?: string; suggestions?: string[]; key?: string }>({ kind: 'idle' });

  useGameScene({ kind: 'idle', line: t(state.kind === 'loading' ? 'game.writing' : state.kind === 'rejected' ? 'game.topicRejected' : 'game.topic') });

  async function build() {
    setState({ kind: 'loading' });
    try {
      const res = await api.startSession(topic.trim(), scope);
      if (res.status === 'rejected') setState({ kind: 'rejected', reason: res.reason, suggestions: res.suggestions });
      else navigate(`/s/${res.session.sessionId}`, { replace: true });
    } catch (err) {
      setState({ kind: 'error', key: errorKeyOf(err) });
    }
  }

  if (state.kind === 'loading') return <LoadingState message={t('topic.planning')} />;

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl">{t('learn.setupTitle')}</h1>
      <div className="flex gap-2" role="group" aria-label={t('topic.scope')}>
        {SCOPES.map((s) => (
          <button key={s} type="button" className="chip flex-1" aria-pressed={scope === s} onClick={() => setScope(s)}>
            {t(`topic.scopes.${s}`)}
          </button>
        ))}
      </div>
      <input className="field text-lg" maxLength={120} value={topic} placeholder={t('learn.topicPlaceholder')}
        onChange={(e) => setTopic(e.target.value)} />
      {state.kind === 'rejected' && (
        <div className="card flex flex-col gap-2 bg-accent" role="alert">
          <p>{state.reason}</p>
          <div className="flex flex-wrap gap-2">
            {state.suggestions?.map((s) => (
              <button key={s} type="button" className="chip" onClick={() => setTopic(s)}>{s}</button>
            ))}
          </div>
        </div>
      )}
      {state.kind === 'error' && <p role="alert">{t(state.key ?? 'errors.generic')}</p>}
      <button type="button" className="btn-primary btn-wide" disabled={topic.trim().length < 2} onClick={() => void build()}>
        {t('topic.build')}
      </button>
    </section>
  );
}
