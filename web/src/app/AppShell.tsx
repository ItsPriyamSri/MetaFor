import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAccount } from '../lib/account';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { FeedbackButton } from '../components/FeedbackButton';
import { GameStage } from '../components/game/GameStage';
import { BackIcon } from '../components/Icons';

/** Onboarding steps from which "back" returns to the role choice (user brief: no dead ends). */
const BACK_TO_ROLE = new Set(['consent', 'guardianPending', 'profile', 'parent']);

/** Profile photo → menu with the user's name, switch role and sign out (user brief). */
function AvatarMenu() {
  const { t } = useTranslation();
  const account = useAccount();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [open]);
  if (!account.user) return null;
  const canSwitch = account.stage !== 'role' && account.stage !== 'loading';
  return (
    <div className="relative" ref={ref}>
      <button type="button" className="avatar" aria-haspopup="menu" aria-expanded={open} aria-label={t('account.menu')}
        onClick={() => setOpen(!open)}>
        {account.user.photo ? <img src={account.user.photo} alt="" referrerPolicy="no-referrer" /> : account.user.name.slice(0, 1)}
      </button>
      {open && (
        <div role="menu" className="card absolute end-0 top-12 z-30 flex w-56 flex-col gap-2">
          <span className="truncate">{account.user.name}</span>
          {canSwitch && (
            <button type="button" role="menuitem" className="btn-secondary btn-wide min-h-10 text-sm"
              onClick={() => { setOpen(false); account.backToRole(); }}>
              {t('account.switchRole')}
            </button>
          )}
          <button type="button" role="menuitem" className="btn-bad btn-wide min-h-10 text-sm"
            onClick={() => { setOpen(false); void account.signOut(); }}>
            {t('account.signOut')}
          </button>
        </div>
      )}
    </div>
  );
}

/** The 9:16 game frame: header (back, title, language, feedback, avatar), body, game strip, nav. */
export function AppShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const account = useAccount();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const ready = account.stage === 'ready';

  const inAppBack = ready && pathname !== '/';
  const roleBack = BACK_TO_ROLE.has(account.stage);
  const showBack = inAppBack || roleBack;
  const goBack = () => {
    if (inAppBack) {
      if (window.history.length > 1) navigate(-1);
      else navigate('/');
    } else account.backToRole();
  };

  return (
    <div className="frame">
      <header className="flex items-center justify-between gap-2 border-b-4 border-black px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          {showBack && (
            <button type="button" className="avatar" aria-label={t('nav.back')} title={t('nav.back')} onClick={goBack}>
              <BackIcon />
            </button>
          )}
          <span className="truncate text-2xl font-extrabold">{t('app.name')}</span>
        </div>
        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          {ready && <FeedbackButton />}
          <AvatarMenu />
        </div>
      </header>
      <main className="frame-body">{children}</main>
      <GameStage />
      {ready && (
        <nav className="bottom-nav" aria-label={t('nav.label')}>
          <NavLink to="/" end>{t('nav.home')}</NavLink>
          <NavLink to="/mindmap">{t('nav.mindmap')}</NavLink>
          <NavLink to="/dashboard">{t('nav.dashboard')}</NavLink>
        </nav>
      )}
    </div>
  );
}
