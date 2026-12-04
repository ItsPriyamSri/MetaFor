import { useCallback, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from './AppShell';
import { AccountProvider, useAccount } from '../lib/account';
import { GameProvider } from '../lib/game';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { Sky } from '../components/Sky';
import { Splash } from '../components/Splash';
import { TeamBadge } from '../components/TeamBadge';
import { ErrorState, LoadingState } from '../components/States';
import { ConsentScreen, ProfileScreen, RoleScreen, SignInScreen } from '../pages/Onboarding';
import { Home, Preferences } from '../pages/Home';
import { NewTopic } from '../pages/NewTopic';
import { Session } from '../pages/Session';
import { MindMap } from '../pages/MindMap';
import { Dashboard } from '../pages/Dashboard';
import { GuardianPendingScreen, LinkChildScreen, ParentalControl, ParentHome } from '../pages/Parents';

/** 5 s splash in the app (user brief); skipped in tests. */
const SPLASH_MS = import.meta.env.MODE === 'test' ? 0 : 5000;

/** Module 1 (Identification) gate: sign-in → role → consent/QR → profile → menu (or parent dashboard). */
function Gate() {
  const { stage, refresh } = useAccount();
  const { pathname } = useLocation();
  if (stage === 'loading') return <LoadingState />;
  if (stage === 'signedOut') return <SignInScreen />;
  if (stage === 'accountError') return <ErrorState onRetry={() => void refresh().catch(() => {})} />;
  // A parent arriving from a child's QR goes straight to linking (role is set there if missing).
  if (pathname.startsWith('/link/') && (stage === 'role' || stage === 'parent')) {
    return (
      <Routes>
        <Route path="/link/:token" element={<LinkChildScreen />} />
      </Routes>
    );
  }
  if (stage === 'role') return <RoleScreen />;
  if (stage === 'consent') return <ConsentScreen />;
  if (stage === 'guardianPending') return <GuardianPendingScreen />;
  if (stage === 'profile') return <ProfileScreen />;
  if (stage === 'parent') {
    return (
      <Routes>
        <Route path="/" element={<ParentHome />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/topic" element={<NewTopic />} />
      <Route path="/s/:id" element={<Session />} />
      <Route path="/mindmap" element={<MindMap />} />
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/preferences" element={<Preferences />} />
      <Route path="/parental" element={<ParentalControl />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function App() {
  const [splashDone, setSplashDone] = useState(SPLASH_MS === 0);
  const finish = useCallback(() => setSplashDone(true), []);
  return (
    <AccountProvider>
      <BrowserRouter>
        <GameProvider>
          <Sky />
          <div className="frame-wrap">
            {splashDone ? (
              <AppShell>
                <ErrorBoundary>
                  <Gate />
                </ErrorBoundary>
              </AppShell>
            ) : (
              <div className="frame">
                <Splash durationMs={SPLASH_MS} onDone={finish} />
              </div>
            )}
          </div>
          <TeamBadge />
        </GameProvider>
      </BrowserRouter>
    </AccountProvider>
  );
}
