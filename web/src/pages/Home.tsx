import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import type { SessionView } from '@shared/schemas/flow';
import { useAccount } from '../lib/account';
import { api } from '../lib/flowApi';
import { dueState, useAccountRecords } from '../lib/records';
import { useGameScene } from '../lib/game';
import { ProfileScreen } from './Onboarding';
import { GearIcon, MapIcon, ShieldIcon, SwordIcon } from '../components/Icons';

const MENU = [
  { to: '/topic', key: 'menu.newTopic', Icon: SwordIcon, tone: 'menu-tile-yellow' },
  { to: '/mindmap', key: 'menu.mindMap', Icon: MapIcon, tone: 'menu-tile-green' },
  { to: '/preferences', key: 'menu.preferences', Icon: GearIcon, tone: 'menu-tile-blue' },
  { to: '/parental', key: 'menu.parental', Icon: ShieldIcon, tone: 'menu-tile-purple' },
] as const;

/** Main menu after onboarding (user brief): NEW TOPIC · MIND MAP · PREFERENCES · PARENTAL CONTROL. */
export function Home() {
  const { t } = useTranslation();
  const { profile } = useAccount();
  const [sessions, setSessions] = useState<SessionView[] | null>(null);
  const records = useAccountRecords();
  const [now] = useState(() => Date.now());
  const due = records.filter((r) => dueState(r, now) !== 'fresh').length;
  useGameScene({ kind: 'idle', line: due > 0 ? t('game.homeDue', { count: due }) : t('game.home', { name: profile?.displayName ?? '' }) });

  useEffect(() => {
    api.listSessions().then(setSessions).catch(() => setSessions([]));
  }, []);

  const active = sessions?.filter((s) => s.status !== 'complete') ?? [];
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl">{t('home.hello', { name: profile?.displayName ?? '' })}</h1>
      <nav className="grid grid-cols-2 gap-3" aria-label={t('menu.label')}>
        {MENU.map((m) => (
          <Link key={m.to} to={m.to} className={`menu-tile menu-tile-square ${m.tone}`}>
            <span className="menu-icon"><m.Icon /></span>
            <span className="text-lg leading-tight">{t(m.key)}</span>
            {m.to === '/mindmap' && due > 0 && <span className="menu-badge">{due}</span>}
          </Link>
        ))}
      </nav>
      {active.length > 0 && <h2 className="text-xl">{t('home.continue')}</h2>}
      {active.map((s) => {
        const done = s.concepts.filter((c) => c.status === 'complete' || c.status === 'flagged').length;
        return (
          <Link key={s.sessionId} to={`/s/${s.sessionId}`} className="card flex flex-col gap-2">
            <span className="text-lg">{s.topic}</span>
            <span className="muted text-sm">{t(`home.status.${s.status}`)} · {t('home.progress', { done, total: s.concepts.length })}</span>
            <span className="xp"><span style={{ width: `${(100 * done) / Math.max(1, s.concepts.length)}%` }} /></span>
          </Link>
        );
      })}
    </section>
  );
}

/** Menu → Preferences: edit the profile (name, goal, interests, analogy style); language is in the header. */
export function Preferences() {
  const navigate = useNavigate();
  const { signOut } = useAccount();
  const { t } = useTranslation();
  useGameScene({ kind: 'idle', line: t('game.preferences') });
  return (
    <div className="flex flex-col gap-4">
      <ProfileScreen onSaved={() => navigate('/')} />
      <button type="button" className="btn-secondary btn-wide" onClick={() => void signOut()}>{t('account.signOut')}</button>
    </div>
  );
}
