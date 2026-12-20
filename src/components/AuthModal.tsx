import { useState } from 'react';
import { Loader2, Lock, X } from 'lucide-react';
import { AetherLogoMark } from './AetherLogo.tsx';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onGoogleSignIn: () => Promise<void>;
}

export function AuthModal({ open, onClose, onGoogleSignIn }: AuthModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSignIn = async () => {
    setLoading(true);
    setError('');
    try {
      await onGoogleSignIn();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in was canceled or blocked.';
      setError(
        msg.includes('popup-closed-by-user')
          ? 'Sign-in window was closed before completing.'
          : msg.includes('popup-blocked')
            ? 'Your browser blocked the sign-in popup. Please allow popups for this site and try again.'
            : 'Unable to sign in right now. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to Aether AI"
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 px-4 backdrop-blur-[2px]"
      onMouseDown={onClose}
    >
      <div
        className="w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-7 shadow-xl dark:border-zinc-800 dark:bg-[#12151B]"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div className="inline-flex items-center gap-2 font-display text-base font-semibold text-zinc-950 dark:text-zinc-100">
            <AetherLogoMark className="h-5 w-5 text-zinc-950 dark:text-zinc-100" />
            <span>Aether AI</span>
          </div>
          <button
            type="button"
            aria-label="Close sign in dialog"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h2 className="mt-5 font-display text-xl font-semibold tracking-tight text-zinc-950 dark:text-white">
          Sign in to sync your workspace
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
          Your conversations, projects, files, usage totals, and audit logs are isolated strictly to
          your account.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
          >
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={handleSignIn}
          disabled={loading}
          className="mt-6 flex w-full items-center justify-center gap-2.5 rounded-lg bg-zinc-950 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          <span>{loading ? 'Signing in…' : 'Continue with Google'}</span>
        </button>

        <div className="mt-5 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          <span>Protected by verified session tokens.</span>
        </div>
      </div>
    </div>
  );
}
