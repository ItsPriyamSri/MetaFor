import { act, fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import type { ReactNode } from 'react';
import { App } from './App';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { Splash } from '../components/Splash';
import { setLanguage } from '../i18n';

vi.mock('../lib/firebase', () => ({ app: {}, getFunctionsClient: vi.fn(), getAuthClient: vi.fn(), getDb: vi.fn() }));

const callMock = vi.fn().mockResolvedValue({});
vi.mock('../lib/callable', async (orig) => ({
  ...(await orig<typeof import('../lib/callable')>()),
  call: (...args: unknown[]) => callMock(...args),
}));

// Drive the onboarding gate directly (module 1: Identification).
const account = {
  stage: 'signedOut' as 'loading' | 'signedOut' | 'role' | 'consent' | 'guardianPending' | 'profile' | 'ready' | 'parent',
  role: null,
  guardianLink: null,
  user: null as null | { uid: string; name: string; photo: string | null },
  profile: null as null | { displayName: string },
  errorKey: null,
  signIn: vi.fn(),
  signOut: vi.fn(),
  refresh: vi.fn(),
};
vi.mock('../lib/account', () => ({
  AccountProvider: ({ children }: { children: ReactNode }) => children,
  useAccount: () => account,
}));

describe('App gate', () => {
  beforeEach(async () => {
    account.stage = 'signedOut';
    account.user = null;
    callMock.mockClear();
    await act(() => setLanguage('en'));
  });

  // TC0.4.3 / TC1.1 — sign-in is the first screen, and it follows the chosen language.
  it('signed out: shows Google sign-in, in Hindi, English and Hinglish', async () => {
    render(<App />);
    expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeInTheDocument();

    await act(() => fireEvent.change(screen.getByRole('combobox', { name: 'Language' }), { target: { value: 'hi' } }));
    expect(screen.getByRole('button', { name: 'Google से साइन इन करें' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('hi-IN');
    expect(document.documentElement.dataset.script).toBe('Deva');

    await act(() => fireEvent.change(screen.getByRole('combobox', { name: 'भाषा' }), { target: { value: 'hinglish' } }));
    expect(screen.getByRole('button', { name: 'Google se sign in karo' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('hi-Latn-IN');
  });

  it('signed out: no app navigation or feedback until onboarding is done', () => {
    render(<App />);
    expect(screen.queryByTestId('feedback-button')).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('consent stage: shows the consent screen before anything else', () => {
    account.stage = 'consent';
    account.user = { uid: 'u1', name: 'Asha', photo: null };
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Before we start' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'I agree' })).toBeDisabled(); // birth year not entered yet
  });

  it('ready: home with bottom navigation and the feedback button', async () => {
    account.stage = 'ready';
    account.user = { uid: 'u1', name: 'Asha', photo: null };
    account.profile = { displayName: 'Asha' };
    callMock.mockImplementation(async (name: string) =>
      name === 'listSessions' ? [] : name === 'getAccount' ? { consentGranted: true, records: [], profile: null, levelOffset: 0 } : {},
    );
    await act(async () => {
      render(<App />);
    });
    expect(screen.getByRole('heading', { name: 'Hi Asha!' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    expect(screen.getByTestId('feedback-button')).toBeInTheDocument();
    expect(callMock).toHaveBeenCalledWith('listSessions', {});
  });

  it('role stage: asks student or parent right after sign-in', () => {
    account.stage = 'role';
    account.user = { uid: 'u1', name: 'Asha', photo: null };
    render(<App />);
    expect(screen.getByRole('button', { name: /I'm a student/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /I'm a parent/ })).toBeInTheDocument();
  });

  it('ready: the main menu has the four game entries', async () => {
    account.stage = 'ready';
    account.user = { uid: 'u1', name: 'Asha', photo: null };
    account.profile = { displayName: 'Asha' };
    callMock.mockImplementation(async (name: string) => (name === 'listSessions' ? [] : { consentGranted: true, records: [], profile: null, levelOffset: 0 }));
    await act(async () => {
      render(<App />);
    });
    const menu = screen.getByRole('navigation', { name: 'Main menu' });
    for (const label of ['NEW TOPIC', 'MIND MAP', 'PREFERENCES', 'PARENTAL CONTROL']) {
      expect(menu).toHaveTextContent(label);
    }
  });

  it('parent stage: shows the parent dashboard (no student menu)', async () => {
    account.stage = 'parent';
    account.user = { uid: 'p1', name: 'Ravi', photo: null };
    callMock.mockImplementation(async (name: string) => (name === 'getChildren' ? [] : {}));
    await act(async () => {
      render(<App />);
    });
    expect(screen.getByRole('heading', { name: 'Your children' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Main menu' })).not.toBeInTheDocument();
  });

  it('splash finishes after its duration', async () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'performance'] });
    const done = vi.fn();
    render(<Splash durationMs={100} onDone={done} />);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    await act(async () => {
      vi.advanceTimersByTime(200);
    });
    expect(done).toHaveBeenCalled();
    vi.useRealTimers();
  });

  // TC0.4.4 — a crash shows a localised error with retry and reports the error.
  it('error boundary shows localised error and reports it', async () => {
    const Boom = () => {
      throw new Error('boom');
    };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await act(() => setLanguage('hi'));
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('कुछ गड़बड़ हो गई');
    expect(screen.getByRole('button', { name: 'फिर से कोशिश करें' })).toBeInTheDocument();
    expect(callMock).toHaveBeenCalledWith('logClientError', expect.objectContaining({ message: 'boom' }));
  });
});
