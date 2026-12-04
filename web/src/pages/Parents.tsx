import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import type { ChildReport, GuardianLink } from '@shared/schemas/account';
import { useAccount } from '../lib/account';
import { api, errorKeyOf } from '../lib/flowApi';
import { useGameScene } from '../lib/game';
import { ErrorState, LoadingState } from '../components/States';

// Parental control (user brief): a child's QR is scanned on the parent's phone; the parent signs in
// as a parent, consents, and then sees the child's progress and activity log.

const SEP = ' · ';

export function linkUrl(token: string): string {
  return `${window.location.origin}/link/${token}`;
}

/** QR code for a parent link (rendered locally — the token never goes to a third-party QR service). */
export function LinkQr({ link }: { link: GuardianLink }) {
  const { t } = useTranslation();
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    QRCode.toDataURL(linkUrl(link.token), { margin: 1, width: 240, errorCorrectionLevel: 'M' })
      .then(setSrc)
      .catch(() => setSrc(null));
  }, [link.token]);
  return (
    <div className="card flex flex-col items-center gap-2">
      {src ? <img src={src} alt={t('parent.qrAlt')} width={240} height={240} /> : <LoadingState />}
      <p className="muted break-all text-center text-xs">{linkUrl(link.token)}</p>
      <p className="muted text-center text-sm">{t('parent.expires', { date: new Date(link.expiresAt).toLocaleDateString() })}</p>
    </div>
  );
}

/** Student under 18: waits here until a parent scans the QR. Checks every 5 s. */
export function GuardianPendingScreen() {
  const { t } = useTranslation();
  const account = useAccount();
  useGameScene({ kind: 'idle', line: t('game.guardian') });
  useEffect(() => {
    const id = setInterval(() => void account.refresh().catch(() => {}), 5000);
    return () => clearInterval(id);
  }, [account]);
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl">{t('parent.pendingTitle')}</h1>
      <p>{t('parent.pendingBody')}</p>
      {account.guardianLink && <LinkQr link={account.guardianLink} />}
      <p className="muted text-sm">{t('parent.pendingWaiting')}</p>
      <button type="button" className="btn-secondary btn-wide" onClick={() => void account.signOut()}>{t('account.signOut')}</button>
    </section>
  );
}

const PARENT_PURPOSES = ['voice', 'reminders'] as const;

/** Opened from the QR on the parent's phone: /link/:token. */
export function LinkChildScreen() {
  const { t } = useTranslation();
  const { token = '' } = useParams();
  const navigate = useNavigate();
  const account = useAccount();
  const [purposes, setPurposes] = useState({ voice: true, reminders: true });
  const [state, setState] = useState<{ kind: 'idle' | 'saving' | 'done' | 'error'; key?: string }>({ kind: 'idle' });
  useGameScene({ kind: 'idle', line: t('game.parentLink') });

  async function approve() {
    setState({ kind: 'saving' });
    try {
      if (account.role !== 'parent') await api.setRole('parent');
      await api.linkChild(token, purposes);
      await account.refresh();
      setState({ kind: 'done' });
    } catch (err) {
      setState({ kind: 'error', key: errorKeyOf(err) });
    }
  }

  if (account.role === 'student') {
    return <ErrorState message={t('parent.studentCannotLink')} onRetry={() => void account.signOut()} />;
  }
  if (state.kind === 'done') {
    return (
      <section className="flex flex-col gap-4">
        <h1 className="text-3xl">{t('parent.linkedTitle')}</h1>
        <p>{t('parent.linkedBody')}</p>
        <button type="button" className="btn-primary btn-wide" onClick={() => navigate('/', { replace: true })}>{t('parent.openDashboard')}</button>
      </section>
    );
  }
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl">{t('parent.linkTitle')}</h1>
      <p className="muted">{t('parent.linkNotice')}</p>
      {PARENT_PURPOSES.map((p) => (
        <label key={p} className="flex items-start gap-3">
          <input type="checkbox" className="mt-1.5 size-5 accent-black" checked={purposes[p]}
            onChange={(e) => setPurposes({ ...purposes, [p]: e.target.checked })} />
          <span>{t(`consent.purposes.${p}`)}</span>
        </label>
      ))}
      {state.kind === 'error' && <p role="alert">{t(state.key ?? 'errors.generic')}</p>}
      <button type="button" className="btn-good btn-wide" disabled={state.kind === 'saving'} onClick={() => void approve()}>
        {state.kind === 'saving' ? t('loading.default') : t('parent.approve')}
      </button>
    </section>
  );
}

/** Parent dashboard: every linked child's progress, quests and activity log. */
export function ParentHome() {
  const { t } = useTranslation();
  const [children, setChildren] = useState<ChildReport[] | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  useGameScene({ kind: 'idle', line: t('game.parentHome') });

  useEffect(() => {
    api.getChildren().then(setChildren).catch((err) => setErrorKey(errorKeyOf(err)));
  }, []);

  if (errorKey) return <ErrorState message={t(errorKey)} />;
  if (!children) return <LoadingState />;
  return (
    <section className="flex flex-col gap-5">
      <h1 className="text-3xl">{t('parent.dashboardTitle')}</h1>
      {children.length === 0 && <p className="card">{t('parent.noChildren')}</p>}
      {children.map((c) => {
        const mastered = c.records.filter((r) => r.passed).length;
        const avg = c.records.length ? Math.round(c.records.reduce((s, r) => s + r.score, 0) / c.records.length) : 0;
        return (
          <article key={c.uid} className="card flex flex-col gap-3">
            <h2 className="text-2xl">{c.displayName || t('parent.child')}</h2>
            {c.goal && <p className="muted text-sm">{t('parent.goal', { goal: t(`profile.goals.${c.goal}`) })}</p>}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="card p-2"><div className="text-2xl">{c.records.length}</div><div className="muted text-xs">{t('dashboard.concepts')}</div></div>
              <div className="card p-2"><div className="text-2xl">{mastered}</div><div className="muted text-xs">{t('dashboard.mastered')}</div></div>
              <div className="card p-2"><div className="text-2xl">{avg}</div><div className="muted text-xs">{t('dashboard.avgScore')}</div></div>
            </div>
            <h3 className="text-lg">{t('parent.quests')}</h3>
            {c.sessions.map((s) => (
              <div key={`${s.topic}-${s.updatedAt}`} className="flex flex-col gap-1">
                <span>{s.topic} · {t('home.progress', { done: s.done, total: s.total })}</span>
                <span className="xp"><span style={{ width: `${(100 * s.done) / Math.max(1, s.total)}%` }} /></span>
              </div>
            ))}
            <h3 className="text-lg">{t('parent.activity')}</h3>
            {c.activity.length === 0 && <p className="muted text-sm">{t('parent.noActivity')}</p>}
            <ul className="flex flex-col gap-2">
              {c.activity.map((a) => (
                <li key={a.at} className="card p-2 text-sm" style={{ background: a.passed ? '#e6f9ee' : '#fff0ee' }}>
                  <span className="block">{[a.concept, `${a.score}/100`, a.passed ? t('parent.passed') : t('parent.notYet')].join(SEP)}</span>
                  <span className="muted block text-xs">
                    {new Date(a.at).toLocaleString()} · {t('parent.hints', { count: a.hintsUsed })}
                  </span>
                  {!a.passed && a.weakAreas.length > 0 && (
                    <span className="muted block text-xs">{t('parent.weak', { list: a.weakAreas.slice(0, 2).join('; ') })}</span>
                  )}
                </li>
              ))}
            </ul>
          </article>
        );
      })}
    </section>
  );
}

/** Student menu → Parental control: share a QR so a parent can follow progress. */
export function ParentalControl() {
  const { t } = useTranslation();
  const [data, setData] = useState<{ link: GuardianLink; linked: boolean } | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  useGameScene({ kind: 'idle', line: t('game.parentalControl') });
  useEffect(() => {
    api.createParentLink().then(setData).catch((err) => setErrorKey(errorKeyOf(err)));
  }, []);
  if (errorKey) return <ErrorState message={t(errorKey)} />;
  if (!data) return <LoadingState />;
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl">{t('menu.parental')}</h1>
      <p className="card" style={{ background: data.linked ? '#e6f9ee' : '#fff8e0' }}>
        {data.linked ? t('parent.statusLinked') : t('parent.statusNotLinked')}
      </p>
      <p>{t('parent.shareBody')}</p>
      <LinkQr link={data.link} />
      <p className="muted text-sm">{t('parent.whatParentsSee')}</p>
    </section>
  );
}
