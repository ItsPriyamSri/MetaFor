import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { LanguageCode } from '@shared/languages';
import { ANALOGY_STYLES, GOALS } from '@shared/schemas/flow';
import { useAccount } from '../lib/account';
import { api, errorKeyOf } from '../lib/flowApi';
import { useGameScene } from '../lib/game';
import { Logo } from '../components/Splash';
import { ParentIcon, StudentIcon } from '../components/Icons';

// Module 1 (Identification): Google sign-in → consent → profile. Each screen has one job.

export function SignInScreen() {
  const { t } = useTranslation();
  const account = useAccount();
  useGameScene({ kind: 'idle', line: t('game.welcome') });
  return (
    <section className="flex min-h-full flex-col items-center justify-center gap-6 text-center">
      <Logo size={110} />
      <h1 className="text-5xl">{t('app.name')}</h1>
      <p className="text-xl">{t('app.tagline')}</p>
      <button type="button" className="btn-primary btn-wide text-lg" onClick={() => void account.signIn()}>
        {t('account.signIn')}
      </button>
      {account.errorKey && <p role="alert" className="text-bad">{t(account.errorKey)}</p>}
      <p className="muted text-sm">{t('account.why')}</p>
    </section>
  );
}

const OPTIONAL_PURPOSES = ['voice', 'aggregates', 'reminders'] as const;

export function ConsentScreen() {
  const { t, i18n } = useTranslation();
  const account = useAccount();
  const [birthYear, setBirthYear] = useState('');
  const [purposes, setPurposes] = useState({ voice: true, aggregates: false, reminders: true });
  useGameScene({ kind: 'idle', line: t('game.consent') });
  const [state, setState] = useState<{ kind: 'idle' | 'saving' | 'guardian' | 'error'; key?: string }>({ kind: 'idle' });
  const year = Number(birthYear);
  const valid = birthYear.length === 4 && year >= 1920 && year <= new Date().getFullYear() - 6;

  async function agree() {
    setState({ kind: 'saving' });
    try {
      const res = await api.consent(year, i18n.language as LanguageCode, purposes);
      // Under 18: the account moves to the QR screen where a parent must scan and consent.
      void res;
      await account.refresh();
    } catch (err) {
      setState({ kind: 'error', key: errorKeyOf(err) });
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl">{t('consent.title')}</h1>
      <p className="muted">{t('consent.notice')}</p>
      <label className="flex flex-col gap-1">
        <span>{t('consent.birthYear')}</span>
        <input className="field w-36" inputMode="numeric" maxLength={4} value={birthYear}
          onChange={(e) => setBirthYear(e.target.value.replace(/\D/g, ''))} />
      </label>
      <div className="card">{t('consent.core')}</div>
      {OPTIONAL_PURPOSES.map((p) => (
        <label key={p} className="flex items-start gap-3">
          <input type="checkbox" className="mt-1.5 size-5 accent-black" checked={purposes[p]}
            onChange={(e) => setPurposes({ ...purposes, [p]: e.target.checked })} />
          <span>{t(`consent.purposes.${p}`)}</span>
        </label>
      ))}
      {state.kind === 'guardian' && <p role="status" className="card bg-accent">{t('consent.guardian')}</p>}
      {state.kind === 'error' && <p role="alert">{t(state.key ?? 'errors.generic')}</p>}
      <button type="button" className="btn-primary btn-wide" disabled={!valid || state.kind === 'saving'} onClick={() => void agree()}>
        {state.kind === 'saving' ? t('loading.default') : t('consent.agree')}
      </button>
      <button type="button" className="btn-secondary btn-wide" onClick={() => void account.signOut()}>{t('consent.decline')}</button>
    </section>
  );
}

const SUGGESTED_INTERESTS = ['cricket', 'football', 'anime', 'movies', 'cooking', 'gaming', 'music', 'nature'] as const;

export function ProfileScreen({ onSaved }: { onSaved?: () => void } = {}) {
  const { t, i18n } = useTranslation();
  const account = useAccount();
  const initial = account.profile;
  const [name, setName] = useState(initial?.displayName ?? account.user?.name.split(' ')[0] ?? '');
  const [goal, setGoal] = useState<(typeof GOALS)[number]>((initial?.goal as (typeof GOALS)[number]) ?? 'school');
  const [interests, setInterests] = useState<string[]>(initial?.interests ?? []);
  const [custom, setCustom] = useState('');
  const [style, setStyle] = useState<(typeof ANALOGY_STYLES)[number]>((initial?.analogyStyle as (typeof ANALOGY_STYLES)[number]) ?? 'playByPlay');
  useGameScene({ kind: 'idle', line: t('game.profile') });
  const [state, setState] = useState<{ saving: boolean; key?: string }>({ saving: false });

  function toggleInterest(value: string) {
    const v = value.trim();
    if (!v) return;
    setInterests((prev) => (prev.includes(v) ? prev.filter((x) => x !== v) : prev.length < 3 ? [...prev, v] : prev));
  }

  async function save() {
    setState({ saving: true });
    try {
      await api.saveProfile({ displayName: name.trim(), goal, interests, analogyStyle: style, language: i18n.language as LanguageCode });
      await account.refresh();
      onSaved?.();
    } catch (err) {
      setState({ saving: false, key: errorKeyOf(err) });
    }
  }

  const ready = name.trim().length >= 1 && interests.length >= 1;
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl">{initial ? t('menu.preferences') : t('profile.title')}</h1>
      <label className="flex flex-col gap-1">
        <span>{t('profile.name')}</span>
        <input className="field" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1">{t('profile.goal')}</legend>
        <div className="flex flex-wrap gap-2">
          {GOALS.map((g) => (
            <button key={g} type="button" className="chip" aria-pressed={goal === g} onClick={() => setGoal(g)}>{t(`profile.goals.${g}`)}</button>
          ))}
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1">{t('profile.interests')}</legend>
        <div className="flex flex-wrap gap-2">
          {[...new Set([...SUGGESTED_INTERESTS, ...interests])].map((i) => (
            <button key={i} type="button" className="chip" aria-pressed={interests.includes(i)} onClick={() => toggleInterest(i)}>
              {SUGGESTED_INTERESTS.includes(i as (typeof SUGGESTED_INTERESTS)[number]) ? t(`profile.interestNames.${i}`) : i}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <input className="field" maxLength={40} value={custom} placeholder={t('profile.customInterest')}
            onChange={(e) => setCustom(e.target.value)} />
          <button type="button" className="btn-secondary" onClick={() => { toggleInterest(custom); setCustom(''); }}>{t('profile.add')}</button>
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1">{t('profile.style')}</legend>
        {ANALOGY_STYLES.map((s) => (
          <button key={s} type="button" className="chip text-start" aria-pressed={style === s} onClick={() => setStyle(s)}>{t(`learn.styles.${s}`)}</button>
        ))}
      </fieldset>
      {state.key && <p role="alert">{t(state.key)}</p>}
      <button type="button" className="btn-primary btn-wide" disabled={!ready || state.saving} onClick={() => void save()}>
        {state.saving ? t('loading.default') : t('profile.save')}
      </button>
    </section>
  );
}

/** After sign-in: "I'm a student" or "I'm a parent" (user brief). */
export function RoleScreen() {
  const { t } = useTranslation();
  const account = useAccount();
  const [state, setState] = useState<{ saving: boolean; key?: string }>({ saving: false });
  useGameScene({ kind: 'idle', line: t('game.role') });

  async function choose(role: 'student' | 'parent') {
    setState({ saving: true });
    try {
      await account.chooseRole(role);
    } catch (err) {
      setState({ saving: false, key: errorKeyOf(err) });
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl">{t('role.title')}</h1>
      {account.role && <p className="muted text-sm">{t('role.last', { role: t(`role.${account.role}`) })}</p>}
      <button type="button" className="menu-tile" disabled={state.saving} onClick={() => void choose('student')}>
        <span className="menu-icon"><StudentIcon /></span>
        <span><span className="block text-xl">{t('role.student')}</span><span className="muted block text-sm">{t('role.studentHint')}</span></span>
      </button>
      <button type="button" className="menu-tile" disabled={state.saving} onClick={() => void choose('parent')}>
        <span className="menu-icon"><ParentIcon /></span>
        <span><span className="block text-xl">{t('role.parent')}</span><span className="muted block text-sm">{t('role.parentHint')}</span></span>
      </button>
      {state.key && <p role="alert">{t(state.key)}</p>}
    </section>
  );
}

