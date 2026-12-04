import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import type { LanguageCode } from '@shared/languages';
import type { LessonView, SessionView, TestResult } from '@shared/schemas/flow';
import { api, errorKeyOf } from '../lib/flowApi';
import { newIdempotencyKey } from '../lib/callable';
import { canListen, canSpeak, listen, speak, stopSpeaking } from '../lib/speech';
import { ErrorState, LoadingState } from '../components/States';
import { starsFor, useGameScene, type GameScene } from '../lib/game';

// Session runner (route /s/:id): plan → rating → lesson → test → result → … → complete.
// The server owns the state; this screen always re-derives what to show from it.

type Phase =
  | { kind: 'loading'; key: string }
  | { kind: 'error'; key: string; retry: () => void }
  | { kind: 'plan'; session: SessionView }
  | { kind: 'rating'; session: SessionView }
  | { kind: 'lesson'; view: LessonView; card: number }
  | { kind: 'test'; view: LessonView }
  | { kind: 'result'; view: LessonView; result: TestResult }
  | { kind: 'complete'; session: SessionView };

const STAR = '★';
const RATING_COLORS = ['#ff5a4e', '#ff8f3c', '#ffcf3a', '#9bd44a', '#36c26b'];

export function Session() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const [phase, setPhase] = useState<Phase>({ kind: 'loading', key: 'loading.default' });
  // Weak links from the last failed test become the villains of the reteach (user brief).
  const [villains, setVillains] = useState<string[]>([]);
  useGameScene(sceneFor(phase, villains, t));

  async function openLesson() {
    setPhase({ kind: 'loading', key: 'learn.writing' });
    try {
      const view = await api.getLesson(id);
      setPhase({ kind: 'lesson', view, card: 0 });
    } catch (err) {
      setPhase({ kind: 'error', key: errorKeyOf(err), retry: () => void openLesson() });
    }
  }

  async function load() {
    setPhase({ kind: 'loading', key: 'loading.default' });
    try {
      const session = await api.getSession(id);
      if (session.status === 'rating') setPhase({ kind: 'plan', session });
      else if (session.status === 'complete') setPhase({ kind: 'complete', session });
      else await openLesson();
    } catch (err) {
      setPhase({ kind: 'error', key: errorKeyOf(err), retry: () => void load() });
    }
  }

  useEffect(() => {
    void load();
    // Reload only when the session id changes; load() reads the latest id itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const toRating = (session: SessionView) => setPhase({ kind: 'rating', session });
  const toTest = (view: LessonView) => setPhase({ kind: 'test', view });
  const toResult = (view: LessonView, result: TestResult) => {
    setVillains(result.result.passed ? [] : result.result.evaluation.weakAreas.slice(0, 3));
    setPhase({ kind: 'result', view, result });
  };
  const toComplete = (session: SessionView) => setPhase({ kind: 'complete', session });

  switch (phase.kind) {
    case 'loading':
      return <LoadingState message={t(phase.key)} />;
    case 'error':
      return <ErrorState message={t(phase.key)} onRetry={phase.retry} />;
    case 'plan':
      return <PlanScreen session={phase.session} onConfirm={() => toRating(phase.session)} />;
    case 'rating':
      return <RatingScreen session={phase.session} onDone={() => void openLesson()} />;
    case 'lesson':
      return <LessonScreen view={phase.view} card={phase.card} setCard={(card) => setPhase({ ...phase, card })}
        onTest={() => toTest(phase.view)} />;
    case 'test':
      return <TestScreen view={phase.view} onResult={(result) => toResult(phase.view, result)} />;
    case 'result':
      return <ResultScreen result={phase.result} onContinue={() => {
        if (phase.result.route === 'topicComplete') toComplete(phase.result.session);
        else void openLesson();
      }} />;
    case 'complete':
      return <CompleteScreen session={phase.session} />;
  }
}

type T = (key: string, opts?: Record<string, unknown>) => string;

/** What the game strip shows for each phase of the session (undefined = the screen drives it). */
function sceneFor(phase: Phase, villains: string[], t: T): GameScene | null | undefined {
  switch (phase.kind) {
    case 'loading':
      return { kind: 'idle', line: t(phase.key === 'learn.writing' ? 'game.writing' : 'game.thinking') };
    case 'error':
      return { kind: 'idle', line: t('game.oops') };
    case 'plan':
    case 'complete': {
      const levels = phase.session.concepts.map((c, i) => ({
        stars: starsFor(c.mastery, c.status === 'complete'),
        current: i === phase.session.currentIndex && phase.kind === 'plan',
        done: c.status === 'complete' || c.status === 'flagged',
      }));
      if (phase.kind === 'plan') return { kind: 'map', levels, line: t('game.plan', { count: levels.length }) };
      return { kind: 'complete', line: t('game.complete'), stars: levels.reduce((s, l) => s + l.stars, 0) };
    }
    case 'rating':
      return { kind: 'idle', line: t('game.rating') };
    case 'lesson':
      return phase.view.kind === 'remediation'
        ? { kind: 'lesson', line: t('game.reteach'), villains }
        : { kind: 'lesson', line: t('game.lesson', { title: phase.view.lesson.conceptTitle }), villains: [] };
    case 'test':
      return undefined;
    case 'result': {
      const r = phase.result.result;
      if (r.passed) return { kind: 'victory', line: t('game.victory'), stars: starsFor(r.score, true) };
      return { kind: 'defeat', line: t(phase.result.route === 'reteach' ? 'game.defeat' : 'game.flagged'), villains };
    }
  }
}

function Progress({ session, label }: { session: SessionView; label: string }) {
  const { t } = useTranslation();
  const done = session.concepts.filter((c) => c.status === 'complete' || c.status === 'flagged').length;
  return (
    <div className="flex flex-col gap-1">
      <span className="text-sm">{t('session.progress', { n: session.currentIndex + 1, total: session.concepts.length })} · {label}</span>
      <span className="xp"><span style={{ width: `${(100 * done) / session.concepts.length}%` }} /></span>
    </div>
  );
}

/** Plan preview as a level path (game reference: level-select map). */
function PlanScreen({ session, onConfirm }: { session: SessionView; onConfirm: () => void }) {
  const { t } = useTranslation();
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl">{session.topic}</h1>
      <p className="muted">{t('session.planIntro')}</p>
      <ol className="flex flex-col gap-3">
        {session.concepts.map((c, i) => (
          <li key={c.id} className="flex items-center gap-3" style={{ marginInlineStart: i % 2 ? 40 : 0 }}>
            <span className="level-coin">{i + 1}</span>
            <span className="card flex-1 py-2">
              <span className="block">{c.title}</span>
              <span className="muted block text-sm">{c.objective}</span>
            </span>
          </li>
        ))}
      </ol>
      <button type="button" className="btn-primary btn-wide" onClick={onConfirm}>{t('session.looksGood')}</button>
    </section>
  );
}

/** Module 3 (Analysis): self-rating 1–5 per concept + known weaknesses. */
function RatingScreen({ session, onDone }: { session: SessionView; onDone: () => void }) {
  const { t } = useTranslation();
  const [ratings, setRatings] = useState<number[]>(() => session.concepts.map(() => 3));
  const [weak, setWeak] = useState('');
  const [state, setState] = useState<{ saving: boolean; key?: string }>({ saving: false });

  async function submit() {
    setState({ saving: true });
    try {
      await api.submitRatings(session.sessionId, ratings, weak.trim());
      onDone();
    } catch (err) {
      setState({ saving: false, key: errorKeyOf(err) });
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl">{t('session.rateTitle')}</h1>
      {session.concepts.map((c, i) => (
        <div key={c.id} className="card flex flex-col gap-2">
          <span>{c.title}</span>
          <div className="flex gap-2" role="radiogroup" aria-label={c.title}>
            {[1, 2, 3, 4, 5].map((r) => (
              <button key={r} type="button" role="radio" aria-checked={ratings[i] === r}
                className="rating-dot" style={{ background: ratings[i] === r ? RATING_COLORS[r - 1] : '#fff' }}
                onClick={() => setRatings((prev) => prev.map((x, j) => (j === i ? r : x)))}>
                {r}
              </button>
            ))}
          </div>
          <span className="muted text-sm">{t(`session.ratingLabels.${ratings[i]}`)}</span>
        </div>
      ))}
      <label className="flex flex-col gap-1">
        <span>{t('session.weaknesses')}</span>
        <textarea className="field min-h-20" maxLength={500} value={weak} placeholder={t('session.weaknessesHint')}
          onChange={(e) => setWeak(e.target.value)} />
      </label>
      {state.key && <p role="alert">{t(state.key)}</p>}
      <button type="button" className="btn-primary btn-wide" disabled={state.saving} onClick={() => void submit()}>
        {state.saving ? t('loading.default') : t('session.startLesson')}
      </button>
    </section>
  );
}

function LessonScreen({ view, card, setCard, onTest }: { view: LessonView; card: number; setCard: (n: number) => void; onTest: () => void }) {
  const { t, i18n } = useTranslation();
  const [flipped, setFlipped] = useState<number | null>(null);
  const L = view.lesson;
  const cards = [
    { title: t('learn.cards.analogy'), body: L.analogy },
    { title: t('learn.cards.explanation'), body: `${L.explanation}\n\n• ${L.keyPoints.join('\n• ')}` },
    { title: t('learn.cards.limits'), body: L.analogyLimits },
    { title: t('learn.cards.example'), body: L.workedExample },
  ];
  const onFlashcards = card === cards.length;
  const current = cards[card];

  return (
    <section className="flex flex-col gap-4">
      <Progress session={view.session} label={view.kind === 'remediation' ? t('session.reteach') : t('session.lesson')} />
      <h1 className="text-2xl">{L.conceptTitle}</h1>
      <div className="flex flex-wrap gap-2 text-sm">
        <span className="chip" title={t('learn.verifiedWhy', view.verified)}>{STAR} {t('learn.verified', view.verified)}</span>
        <span className="chip">{t('learn.difficulty', { d: L.difficulty })}</span>
        <span className="chip">{L.interestUsed}</span>
      </div>
      {current && (
        <article className="card">
          <h2 className="mb-2 text-lg">{current.title}</h2>
          <div className="whitespace-pre-line">{current.body}</div>
          {canSpeak() && (
            <button type="button" className="btn-secondary mt-3" onClick={() => speak(current.body, i18n.language as LanguageCode)}>
              {t('learn.readAloud')}
            </button>
          )}
        </article>
      )}
      {onFlashcards && (
        <div className="flex flex-col gap-3">
          <h2 className="text-lg">{t('learn.cards.flashcards')}</h2>
          {L.flashcards.map((f, i) => (
            <button key={f.front} type="button" className="card min-h-24 text-start" aria-pressed={flipped === i}
              onClick={() => setFlipped(flipped === i ? null : i)}>
              {flipped === i ? f.back : f.front}
              <span className="muted mt-2 block text-xs">{t('session.tapToFlip')}</span>
            </button>
          ))}
        </div>
      )}
      <div className="flex gap-3">
        {card > 0 && <button type="button" className="btn-secondary" onClick={() => setCard(card - 1)}>{t('learn.back')}</button>}
        <button type="button" className="btn-primary flex-1"
          onClick={() => { stopSpeaking(); if (onFlashcards) onTest(); else setCard(card + 1); }}>
          {onFlashcards ? t('learn.takeTest') : t('learn.next')}
        </button>
      </div>
    </section>
  );
}

/** Module 5 (Testing): A) explain-back (type or speak), B) one MCQ per screen. */
function TestScreen({ view, onResult }: { view: LessonView; onResult: (r: TestResult) => void }) {
  const { t, i18n } = useTranslation();
  const L = view.lesson;
  const [step, setStep] = useState(0); // 0 = explain-back, 1..n = MCQs
  const [answer, setAnswer] = useState('');
  const [choices, setChoices] = useState<number[]>([]);
  const [listening, setListening] = useState(false);
  const [state, setState] = useState<{ sending: boolean; key?: string }>({ sending: false });
  const stopRef = useRef<(() => void) | null>(null);
  // Wizard hints (user brief): one per step on request; judged server-side so they never leak the answer.
  const [hints, setHints] = useState<Record<number, string>>({});
  const [hintState, setHintState] = useState<{ loading: boolean; key?: string }>({ loading: false });
  async function askHint() {
    setHintState({ loading: true });
    try {
      const res = await api.getHint(view.session.sessionId, step);
      setHints((h) => ({ ...h, [step]: res.hint }));
      setHintState({ loading: false });
    } catch (err) {
      setHintState({ loading: false, key: errorKeyOf(err) });
    }
  }
  const hint = hints[step];
  // Battle: one challenger per step (explain-back + each MCQ); one falls as each step is answered.
  useGameScene({
    kind: 'battle',
    line: hint ?? t(hintState.loading ? 'game.hintThinking' : step === 0 ? 'game.battleExplain' : 'game.battleMcq'),
    foes: 1 + L.mcqs.length,
    defeated: step,
  });
  const hintBox = (
    <div className="flex flex-col gap-2">
      {hint ? (
        <p className="card wizard">{hint}</p>
      ) : (
        <button type="button" className="btn-secondary" disabled={hintState.loading} onClick={() => void askHint()}>
          {hintState.loading ? t('game.hintThinking') : t('session.askWizard')}
        </button>
      )}
      {hintState.key && <p role="alert" className="text-sm">{t(hintState.key)}</p>}
    </div>
  );
  // One idempotency key for this attempt: a retry or double tap can never grade twice.
  const [attemptKey] = useState(newIdempotencyKey);

  function toggleMic() {
    if (listening) return stopRef.current?.();
    const before = answer ? `${answer.trim()} ` : '';
    setListening(true);
    stopRef.current = listen(i18n.language as LanguageCode, (text) => setAnswer(before + text), () => setListening(false));
  }

  async function submit() {
    setState({ sending: true });
    try {
      onResult(await api.submitTest(attemptKey, view.session.sessionId, answer.trim(), choices));
    } catch (err) {
      setState({ sending: false, key: errorKeyOf(err) });
    }
  }

  if (state.sending) return <LoadingState message={t('learn.grading')} />;

  if (step === 0) {
    return (
      <section className="flex flex-col gap-4">
        <Progress session={view.session} label={t('session.test')} />
        <h1 className="text-2xl">{L.explainPrompt}</h1>
        <textarea className="field min-h-44" maxLength={4000} value={answer} placeholder={t('learn.answerPlaceholder')}
          onChange={(e) => setAnswer(e.target.value)} />
        {canListen() && (
          <button type="button" className={listening ? 'btn-bad' : 'btn-secondary'} aria-pressed={listening} onClick={toggleMic}>
            {listening ? t('learn.stopMic') : t('learn.useMic')}
          </button>
        )}
        <p className="muted text-sm">{t('learn.micHint')}</p>
        {hintBox}
        <button type="button" className="btn-primary btn-wide" disabled={answer.trim().length < 10} onClick={() => setStep(1)}>
          {t('learn.next')}
        </button>
      </section>
    );
  }

  const qi = step - 1;
  const q = L.mcqs[qi]!;
  const last = qi === L.mcqs.length - 1;
  return (
    <section className="flex flex-col gap-4">
      <Progress session={view.session} label={t('session.question', { n: qi + 1, total: L.mcqs.length })} />
      <h1 className="text-xl">{q.question}</h1>
      {q.options.map((o, oi) => (
        <button key={o} type="button" className="chip text-start" aria-pressed={choices[qi] === oi}
          onClick={() => setChoices((prev) => { const n = [...prev]; n[qi] = oi; return n; })}>
          {o}
        </button>
      ))}
      {hintBox}
      {state.key && <p role="alert">{t(state.key)}</p>}
      <div className="flex gap-3">
        <button type="button" className="btn-secondary" onClick={() => setStep(step - 1)}>{t('learn.back')}</button>
        <button type="button" className="btn-primary flex-1" disabled={choices[qi] === undefined}
          onClick={() => (last ? void submit() : setStep(step + 1))}>
          {last ? t('learn.submit') : t('learn.next')}
        </button>
      </div>
    </section>
  );
}

/** Module 6 (Feedback): show the result and the route the server chose. */
function ResultScreen({ result, onContinue }: { result: TestResult; onContinue: () => void }) {
  const { t } = useTranslation();
  const { result: r, route, failedPrerequisite } = result;
  const stars = r.score >= 90 ? 3 : r.score >= 80 ? 2 : r.passed ? 1 : 0;
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl">{r.passed ? t('learn.passTitle') : t('learn.failTitle')}</h1>
      <p className="text-5xl" style={{ color: r.passed ? '#1f8f4c' : '#d0362b' }}>{r.score}/100</p>
      <p className="text-3xl" aria-label={t('session.stars', { count: stars })}>
        {[0, 1, 2].map((i) => <span key={i} style={{ color: i < stars ? '#ffb800' : '#d8d8d8' }}>{STAR}</span>)}
      </p>
      <p className="muted text-sm">{t('learn.breakdown', { explain: r.evaluation.explainScore, mcq: r.mcqScore, pass: r.passThreshold })}</p>
      <div className="card wizard">{r.evaluation.feedbackToLearner}</div>
      <ul className="flex flex-col gap-2">
        {r.evaluation.rubricHits.map((h) => (
          <li key={h.keyPoint} className="card text-sm" style={{ background: h.hit ? '#e6f9ee' : '#fff0ee' }}>
            {h.keyPoint}
            {h.hit && h.evidence && <span className="muted mt-1 block">{t('session.yourWords', { q: h.evidence })}</span>}
          </li>
        ))}
      </ul>
      {r.mcqResults.filter((m) => !m.correct && m.misconception).map((m) => (
        <p key={m.question} className="card text-sm">{t('learn.misconception', { m: m.misconception })}</p>
      ))}
      {failedPrerequisite && <p className="card bg-accent">{t('session.prereq', { p: failedPrerequisite })}</p>}
      {!r.passed && r.evaluation.weakAreas.length > 0 && (
        <div className="flex flex-col gap-1">
          <h2 className="text-lg">{t('learn.weakAreas')}</h2>
          <ul className="list-disc ps-6">{r.evaluation.weakAreas.map((w) => <li key={w}>{w}</li>)}</ul>
        </div>
      )}
      <button type="button" className={route === 'reteach' ? 'btn-bad btn-wide' : 'btn-good btn-wide'} onClick={onContinue}>
        {t(`session.routes.${route}`)}
      </button>
    </section>
  );
}

function CompleteScreen({ session }: { session: SessionView }) {
  const { t } = useTranslation();
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl">{t('session.completeTitle')}</h1>
      <p className="muted">{session.topic}</p>
      {session.concepts.map((c, i) => (
        <div key={c.id} className="card flex items-center gap-3">
          <span className="level-coin">{i + 1}</span>
          <span className="flex-1">
            <span className="block">{c.title}</span>
            <span className="muted block text-sm">{t('session.conceptStats', { mastery: c.mastery ?? 0, attempts: c.attempts })}</span>
          </span>
          {c.status === 'flagged' && <span className="chip bg-bad text-sm">{t('session.flagged')}</span>}
        </div>
      ))}
      <Link to="/mindmap" className="btn-primary btn-wide">{t('nav.mindmap')}</Link>
      <Link to="/topic" className="btn-secondary btn-wide">{t('home.newTopic')}</Link>
    </section>
  );
}
