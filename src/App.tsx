import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { AuthModal } from './components/AuthModal.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { WorkspaceShell } from './components/workspace/WorkspaceShell.tsx';
import { auth, logOut, signInWithGoogle, testConnection } from './lib/firebase.ts';
import { installGlobalErrorReporting } from './lib/telemetry.ts';
import type { AppRoute, SettingsTab, ThemePreference } from './types/aether.ts';

function resolveIsDark(pref: ThemePreference): boolean {
  if (pref === 'dark') return true;
  if (pref === 'light') return false;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
}

function getInitialRoute(): AppRoute {
  if (typeof window === 'undefined') return 'landing';
  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1' || window.location.pathname.startsWith('/workspace')) {
    return 'workspace';
  }
  return 'landing';
}

function getInitialTheme(): ThemePreference {
  if (typeof window === 'undefined') return 'light';
  const stored = window.localStorage.getItem('aether-theme');
  if (stored === 'dark' || stored === 'light' || stored === 'system') return stored;
  return 'light';
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(getInitialRoute);
  const [themePref, setThemePref] = useState<ThemePreference>(getInitialTheme);
  const [isDark, setIsDark] = useState<boolean>(() => resolveIsDark(getInitialTheme()));
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [initialSettingsTab, setInitialSettingsTab] = useState<SettingsTab>('profile');
  const [initialPrompt, setInitialPrompt] = useState<string>('');

  useEffect(() => {
    void testConnection();
    const uninstallErrors = installGlobalErrorReporting();
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return () => {
      uninstallErrors();
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const apply = () => {
      const dark = resolveIsDark(themePref);
      setIsDark(dark);
      document.documentElement.classList.toggle('dark', dark);
    };
    apply();
    window.localStorage.setItem('aether-theme', themePref);

    if (themePref === 'system' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const listener = () => apply();
      mq.addEventListener('change', listener);
      return () => mq.removeEventListener('change', listener);
    }
  }, [themePref]);

  const handleToggleTheme = useCallback(() => {
    setThemePref((prev) => (resolveIsDark(prev) ? 'light' : 'dark'));
  }, []);

  const handleApplyThemePreference = useCallback((pref: ThemePreference) => {
    setThemePref(pref);
  }, []);

  const handleOpenWorkspace = useCallback(
    (options?: { openBilling?: boolean; initialPrompt?: string }) => {
      setInitialSettingsTab(options?.openBilling ? 'billing' : 'profile');
      setInitialPrompt(options?.initialPrompt?.trim() ?? '');
      setRoute('workspace');
      window.scrollTo({ top: 0 });
    },
    [],
  );

  const handleSignOut = useCallback(async () => {
    await logOut();
  }, []);

  return (
    <ErrorBoundary>
      {route === 'landing' ? (
        <LandingPage
          isDark={isDark}
          onToggleTheme={handleToggleTheme}
          onOpenWorkspace={handleOpenWorkspace}
          onOpenAuth={() => setAuthModalOpen(true)}
          isSignedIn={Boolean(firebaseUser)}
        />
      ) : (
        <WorkspaceShell
          firebaseUser={firebaseUser}
          authReady={authReady}
          isDark={isDark}
          onToggleTheme={handleToggleTheme}
          onApplyThemePreference={handleApplyThemePreference}
          onGoLanding={() => {
            setInitialPrompt('');
            setRoute('landing');
            window.scrollTo({ top: 0 });
          }}
          onOpenAuth={() => setAuthModalOpen(true)}
          onSignOut={() => void handleSignOut()}
          initialSettingsTab={initialSettingsTab}
          initialPrompt={initialPrompt}
          onConsumeInitialPrompt={() => setInitialPrompt('')}
        />
      )}

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onGoogleSignIn={async () => {
          await signInWithGoogle();
          setRoute('workspace');
        }}
      />
    </ErrorBoundary>
  );
}
