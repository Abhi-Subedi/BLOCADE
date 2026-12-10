'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  FolderOpen,
  Info,
  MailCheck,
  Sparkles,
} from 'lucide-react';
import { BloceraLogo } from '@/components/ui/blocera-logo';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { apiFetch, type AuthSessionResponse } from '@/services/workspace-service';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createAccountSchema, resetPasswordSchema, signInSchema } from '@/lib/validations';
import { cn } from '@/lib/utils';

/**
 * Map provider/network error text to a user-safe message. Raw Supabase/SQL details
 * should never reach the UI.
 */
export function toFriendlyAuthError(message: string): string {
  const text = (message || '').trim();
  if (!text) return 'Something went wrong. Please try again.';

  const normalized = text.toLowerCase();

  if (
    normalized.includes('invalid login credentials') ||
    normalized.includes('invalid email or password')
  ) {
    return 'The email or password you entered is incorrect.';
  }
  if (normalized.includes('email not confirmed')) {
    return 'Please confirm your email address before signing in.';
  }
  if (
    normalized.includes('user already registered') ||
    normalized.includes('already been registered') ||
    normalized.includes('already exists')
  ) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (
    normalized.includes('rate limit') ||
    normalized.includes('too many requests') ||
    normalized.includes('over_email_send_rate_limit')
  ) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (
    normalized.includes('network') ||
    normalized.includes('failed to fetch') ||
    normalized.includes('fetch failed') ||
    normalized.includes('timeout')
  ) {
    return 'We could not reach the server. Check your connection and try again.';
  }
  if (normalized.includes('weak password') || normalized.includes('password should be')) {
    return 'Choose a stronger password.';
  }
  if (normalized.includes('invalid token') || normalized.includes('expired')) {
    return 'This link or code is invalid or has expired. Request a new one.';
  }
  if (normalized.includes('signups not allowed')) {
    return 'Account creation is currently disabled. Please contact support.';
  }

  // Scrub internal/provider details while preserving intentional app messages.
  const rawSignals = [
    'supabase',
    'jwt',
    'pgrst',
    'postgres',
    'sql',
    'duplicate key',
    'status code',
    'request failed',
    'auth.',
  ];
  if (rawSignals.some((signal) => normalized.includes(signal))) {
    return 'Something went wrong. Please try again.';
  }

  return text;
}

export type AuthScreen =
  | 'sign-in'
  | 'create-account'
  | 'forgot-password'
  | 'reset-password'
  | 'verify-email'
  | 'onboarding-1'
  | 'onboarding-2'
  | 'onboarding-3'
  | 'onboarding-4';

export function AuthExperience({ initialScreen = 'sign-in' }: { initialScreen?: AuthScreen }) {
  const router = useRouter();
  const authStatus = useWorkspaceStore((state) => state.authStatus);
  const needsFirstAccount = useWorkspaceStore((state) => state.needsFirstAccount);
  const capabilities = useWorkspaceStore((state) => state.capabilities);
  const hydrateFromServer = useWorkspaceStore((state) => state.hydrateFromServer);
  const updateWorkspaceSettings = useWorkspaceStore((state) => state.updateWorkspaceSettings);
  const setTheme = useWorkspaceStore((state) => state.setTheme);
  const pushToast = useWorkspaceStore((state) => state.pushToast);

  const supabaseEnabled = isSupabaseConfigured();

  const [screen, setScreen] = useState<AuthScreen>(initialScreen);
  const screenRef = useRef<AuthScreen>(screen);
  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);

  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Sign in state
  const [signInEmail, setSignInEmail] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [signInError, setSignInError] = useState<string | null>(null);

  // Register state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');
  const [regTerms, setRegTerms] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);

  // Verification / Reset token state
  const [verifyEmailAddr, setVerifyEmailAddr] = useState('');
  const [verifyToken, setVerifyToken] = useState('');
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSent, setForgotSent] = useState(false);
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [resetToken, setResetToken] = useState('');
  const [resetExpiredPreview, setResetExpiredPreview] = useState(false);
  const [supabaseRecoveryReady, setSupabaseRecoveryReady] = useState(false);
  const [resetPwd, setResetPwd] = useState('');
  const [resetConfirm, setResetConfirm] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);

  // Onboarding state
  const [wsTitle, setWsTitle] = useState('My Workspace');
  const [wsUseCase, setWsUseCase] = useState<'University' | 'Engineering' | 'Creator' | 'Team'>('University');
  const [onboardTheme, setOnboardTheme] = useState<'light' | 'dark'>('light');

  const exchangeSupabaseAccessToken = useCallback(
    async (accessToken: string) => {
      const res = await apiFetch<AuthSessionResponse & { isNewAccount?: boolean }>(
        '/api/auth/supabase-session',
        {
          method: 'POST',
          body: { accessToken },
        }
      );
      if (!res.ok || !res.data?.snapshot) {
        return { ok: false as const, error: res.error || 'Could not establish workspace session.' };
      }
      hydrateFromServer(res.data.snapshot, {
        authenticated: true,
        needsFirstAccount: false,
        capabilities: res.data.capabilities,
      });
      return {
        ok: true as const,
        isNewAccount: Boolean(res.data.isNewAccount),
        snapshot: res.data.snapshot,
      };
    },
    [hydrateFromServer]
  );

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!active || typeof window === 'undefined') return;
      const params = new URLSearchParams(window.location.search);
      if (params.get('mode') === 'reset') {
        setScreen('reset-password');
        if (data.session) {
          setSupabaseRecoveryReady(true);
        }
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY') {
        setSupabaseRecoveryReady(true);
        setScreen('reset-password');
      } else if (event === 'SIGNED_IN' && session?.access_token && screenRef.current === 'verify-email') {
        void exchangeSupabaseAccessToken(session.access_token).then((result) => {
          if (!active) return;
          if (result.ok) {
            setWsTitle(result.snapshot.workspace.name);
            pushToast('Email verified via Supabase', 'success');
            setScreen('onboarding-1');
          }
        });
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [exchangeSupabaseAccessToken, pushToast]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = signInSchema.safeParse({ email: signInEmail, password: signInPassword });
    if (!parsed.success) {
      setSignInError(parsed.error.issues[0]?.message ?? 'Invalid sign in credentials');
      return;
    }

    setSubmitting(true);
    setSignInError(null);

    const supabase = getSupabaseBrowserClient();
    if (supabaseEnabled && supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (error) {
        setSubmitting(false);
        if (error.message.toLowerCase().includes('email not confirmed')) {
          setVerifyEmailAddr(parsed.data.email);
          setSignInError('Please confirm your email address first (enter the 6-digit code from your inbox).');
          setScreen('verify-email');
          return;
        }
        setSignInError(toFriendlyAuthError(error.message || 'Invalid email or password.'));
        return;
      }

      const accessToken = data.session?.access_token;
      if (!accessToken) {
        setSubmitting(false);
        setSignInError('Supabase did not return an active session token.');
        return;
      }

      const exchanged = await exchangeSupabaseAccessToken(accessToken);
      setSubmitting(false);
      if (!exchanged.ok) {
        setSignInError(toFriendlyAuthError(exchanged.error));
        return;
      }

      pushToast('Signed in via Supabase Auth', 'success');
      router.push('/');
      return;
    }

    const res = await apiFetch<AuthSessionResponse>('/api/auth/login', {
      method: 'POST',
      body: parsed.data,
    });
    setSubmitting(false);

    if (!res.ok || !res.data?.snapshot) {
      setSignInError(toFriendlyAuthError(res.error || 'Invalid email or password.'));
      return;
    }

    hydrateFromServer(res.data.snapshot, {
      authenticated: true,
      needsFirstAccount: false,
      capabilities: res.data.capabilities,
    });
    pushToast('Signed in to your Blocera workspace', 'success');
    router.push('/');
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = createAccountSchema.safeParse({
      fullName: regName,
      email: regEmail,
      password: regPassword,
      confirmPassword: regConfirm,
      acceptTerms: regTerms,
    });
    if (!parsed.success) {
      setRegError(parsed.error.issues[0]?.message ?? 'Please check all registration fields');
      return;
    }

    setSubmitting(true);
    setRegError(null);

    const supabase = getSupabaseBrowserClient();
    if (supabaseEnabled && supabase) {
      const emailRedirectTo =
        typeof window !== 'undefined' ? `${window.location.origin}/auth` : undefined;

      const { data, error } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          emailRedirectTo,
          data: {
            full_name: parsed.data.fullName,
          },
        },
      });

      if (error) {
        setSubmitting(false);
        setRegError(toFriendlyAuthError(error.message || 'Could not create Supabase account.'));
        return;
      }

      setVerifyEmailAddr(parsed.data.email);

      if (data.session?.access_token) {
        const exchanged = await exchangeSupabaseAccessToken(data.session.access_token);
        setSubmitting(false);
        if (!exchanged.ok) {
          setRegError(toFriendlyAuthError(exchanged.error));
          return;
        }
        setWsTitle(exchanged.snapshot.workspace.name);
        pushToast('Supabase account created and workspace initialized', 'success');
        setScreen('onboarding-1');
        return;
      }

      setSubmitting(false);
      setWsTitle(`${parsed.data.fullName.split(' ')[0]}'s Workspace`);
      pushToast('Check your email for the confirmation link or 6-digit code', 'success');
      setScreen('verify-email');
      return;
    }

    const res = await apiFetch<
      AuthSessionResponse & {
        verificationDelivery?: { mode: 'smtp' | 'preview'; previewToken?: string };
      }
    >('/api/auth/register', {
      method: 'POST',
      body: parsed.data,
    });
    setSubmitting(false);

    if (!res.ok || !res.data?.snapshot) {
      setRegError(toFriendlyAuthError(res.error || 'Could not create account.'));
      return;
    }

    hydrateFromServer(res.data.snapshot, {
      authenticated: true,
      needsFirstAccount: false,
      capabilities: res.data.capabilities,
    });

    if (res.data.verificationDelivery?.previewToken) {
      setVerifyToken(res.data.verificationDelivery.previewToken);
    }
    setWsTitle(res.data.snapshot.workspace.name);
    pushToast('Account created and workspace initialized', 'success');
    setScreen('verify-email');
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.includes('@')) return;
    setSubmitting(true);
    setForgotError(null);

    const supabase = getSupabaseBrowserClient();
    if (supabaseEnabled && supabase) {
      const redirectTo =
        typeof window !== 'undefined' ? `${window.location.origin}/auth?mode=reset` : undefined;
      const { error } = await supabase.auth.resetPasswordForEmail(forgotEmail.trim(), {
        redirectTo,
      });
      setSubmitting(false);
      if (error) {
        setForgotError(toFriendlyAuthError(error.message || 'Unable to send reset email.'));
        return;
      }
      setForgotSent(true);
      return;
    }

    const res = await apiFetch<{
      ok: boolean;
      delivery?: { mode: 'smtp' | 'preview'; previewToken?: string };
    }>('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: forgotEmail },
    });
    setSubmitting(false);
    if (!res.ok) {
      setForgotError(toFriendlyAuthError(res.error || 'Unable to send reset email.'));
      return;
    }
    if (res.ok) {
      setForgotSent(true);
      if (res.data?.delivery?.previewToken) {
        setResetToken(res.data.delivery.previewToken);
      }
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = resetPasswordSchema.safeParse({ password: resetPwd, confirmPassword: resetConfirm });
    if (!parsed.success) {
      setResetError(parsed.error.issues[0]?.message ?? 'Invalid password');
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (supabaseEnabled && supabase && supabaseRecoveryReady) {
      setSubmitting(true);
      setResetError(null);
      const { error } = await supabase.auth.updateUser({
        password: parsed.data.password,
      });
      setSubmitting(false);
      if (error) {
        setResetError(toFriendlyAuthError(error.message || 'Could not update password.'));
        return;
      }
      pushToast('Password updated via Supabase Auth. Sign in with your new password.', 'success');
      setScreen('sign-in');
      return;
    }

    if (!resetToken.trim()) {
      setResetError(
        supabaseEnabled
          ? 'Open the password recovery link sent to your email first to authorize a password reset.'
          : 'Enter the reset token from your email.'
      );
      return;
    }

    setSubmitting(true);
    setResetError(null);
    const res = await apiFetch<{ ok: boolean }>('/api/auth/reset-password', {
      method: 'POST',
      body: {
        token: resetToken.trim(),
        password: parsed.data.password,
        confirmPassword: parsed.data.confirmPassword,
      },
    });
    setSubmitting(false);

    if (!res.ok) {
      setResetError(toFriendlyAuthError(res.error || 'Reset token invalid or expired.'));
      return;
    }

    pushToast('Password reset successfully. Sign in with your new password.', 'success');
    setScreen('sign-in');
  };

  const handleVerifyEmail = async () => {
    setVerifyError(null);
    const targetEmail = (verifyEmailAddr || regEmail || signInEmail).trim();

    const supabase = getSupabaseBrowserClient();
    if (supabaseEnabled && supabase) {
      if (!verifyToken.trim()) {
        const { data } = await supabase.auth.getSession();
        if (data.session?.access_token) {
          const exchanged = await exchangeSupabaseAccessToken(data.session.access_token);
          if (exchanged.ok) {
            setWsTitle(exchanged.snapshot.workspace.name);
            setScreen('onboarding-1');
            return;
          }
        }
        setVerifyError('Enter the 6-digit verification code from your email or click the confirmation link.');
        return;
      }

      if (!targetEmail) {
        setVerifyError('Enter the email address you registered with to verify the code.');
        return;
      }

      setSubmitting(true);
      const { data, error } = await supabase.auth.verifyOtp({
        email: targetEmail,
        token: verifyToken.trim(),
        type: 'signup',
      });

      if (error) {
        setSubmitting(false);
        setVerifyError(toFriendlyAuthError(error.message || 'Invalid or expired verification code.'));
        return;
      }

      if (data.session?.access_token) {
        const exchanged = await exchangeSupabaseAccessToken(data.session.access_token);
        setSubmitting(false);
        if (!exchanged.ok) {
          setVerifyError(toFriendlyAuthError(exchanged.error));
          return;
        }
        setWsTitle(exchanged.snapshot.workspace.name);
      } else {
        setSubmitting(false);
      }

      pushToast('Email verified via Supabase', 'success');
      setScreen('onboarding-1');
      return;
    }

    if (!verifyToken.trim()) {
      setScreen('onboarding-1');
      return;
    }
    setSubmitting(true);
    const res = await apiFetch<{ ok: boolean }>('/api/auth/verify-email', {
      method: 'POST',
      body: { action: 'verify', token: verifyToken.trim() },
    });
    setSubmitting(false);

    if (!res.ok) {
      setVerifyError(toFriendlyAuthError(res.error || 'Invalid or expired verification code.'));
      return;
    }
    pushToast('Email verified', 'success');
    setScreen('onboarding-1');
  };

  const handleCompleteOnboarding = async () => {
    const cleanName = wsTitle.trim() || 'My Workspace';
    updateWorkspaceSettings({ workspaceName: cleanName });
    setTheme(onboardTheme);
    if (authStatus === 'authenticated') {
      await apiFetch('/api/workspace', {
        method: 'PATCH',
        body: {
          workspaceName: cleanName,
          workspaceDescription: `${wsUseCase} workspace configured during Blocera onboarding.`,
          theme: onboardTheme,
        },
      });
    }
    pushToast('Workspace personalized and saved!', 'success');
    router.push('/');
  };

  return (
    <div className="min-h-screen bg-background text-on-surface flex flex-col">
      {/* Top Bar */}
      <header className="flex h-14 items-center justify-between border-b border-border bg-surface px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-muted hover:text-on-surface"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Workspace
          </Link>
          <span className="text-border">|</span>
          <BloceraLogo size="sm" />
        </div>

        {/* Screen Switcher (design-review aid, never shipped to production) */}
        {process.env.NODE_ENV !== 'production' && (
          <div className="flex items-center gap-2">
            <label htmlFor="auth-screen-select" className="hidden sm:inline text-[11px] text-on-surface-muted">
              Flow View:
            </label>
            <select
              id="auth-screen-select"
              value={screen}
              onChange={(e) => setScreen(e.target.value as AuthScreen)}
              className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-on-surface"
            >
              <option value="sign-in">1. Sign In</option>
              <option value="create-account">2. Create Account</option>
              <option value="forgot-password">3. Forgot Password</option>
              <option value="reset-password">4. Reset Password</option>
              <option value="verify-email">5. Email Verification</option>
              <option value="onboarding-1">6. Onboarding — Welcome</option>
              <option value="onboarding-2">7. Onboarding — Create Workspace</option>
              <option value="onboarding-3">8. Onboarding — Personalize</option>
              <option value="onboarding-4">9. Onboarding — Ready</option>
            </select>
          </div>
        )}
      </header>

      <div className="flex flex-1 flex-col lg:flex-row">
        {/* Left Brand Showcase */}
        <aside className="hidden lg:flex lg:w-5/12 flex-col justify-between border-r border-border bg-surface p-10">
          <div className="space-y-6">
            <BloceraLogo size="lg" />
            <div className="space-y-2">
              <h1 className="text-3xl font-bold tracking-tight text-on-surface">
                Think Clearly. Organize Everything.
              </h1>
              <p className="text-sm leading-relaxed text-on-surface-muted">
                Blocera brings structured block editing, nested notebooks, and fast workspace search into a calm, distraction-free platform.
              </p>
            </div>

            <div className="rounded-xl border border-border bg-background p-5 space-y-3">
              <p className="text-xs font-semibold text-on-surface">Workspace Structure</p>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between rounded-lg border border-border bg-surface px-3 py-2">
                  <span className="flex items-center gap-2 font-medium">
                    <FolderOpen className="h-3.5 w-3.5 text-primary" />
                    University · Physics
                  </span>
                  <span className="text-on-surface-muted">5 pages</span>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border bg-surface px-3 py-2">
                  <span className="flex items-center gap-2 font-medium">
                    <FileText className="h-3.5 w-3.5 text-primary" />
                    Electromagnetism
                  </span>
                  <span className="text-on-surface-muted">Maxwell & Faraday</span>
                </div>
              </div>
            </div>
          </div>

          <p className="text-xs text-on-surface-muted">
            {supabaseEnabled
              ? 'Secured with Supabase Auth and HTTP-only server-verified sessions.'
              : 'Secured with scrypt password hashing and HTTP-only signed sessions.'}
          </p>
        </aside>

        {/* Right Interactive Auth / Onboarding Card */}
        <main className="flex flex-1 items-center justify-center p-4 sm:p-8">
          <div className="w-full max-w-md space-y-4">
            {supabaseEnabled && (screen === 'sign-in' || screen === 'create-account') && (
              <div className="flex items-start gap-2 rounded-xl border border-primary/25 bg-primary-container/40 px-3.5 py-2.5 text-[11px] text-on-surface">
                <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                <span>
                  <strong className="font-semibold">Supabase Auth connected:</strong> Create an account or sign in with your Supabase project credentials to persist notebooks, pages, and demo billing records.
                </span>
              </div>
            )}

            {!supabaseEnabled && needsFirstAccount && screen === 'sign-in' && (
              <div className="flex items-start gap-2 rounded-xl border border-primary/25 bg-primary-container/40 px-3.5 py-2.5 text-[11px] text-on-surface">
                <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                <span>
                  <strong>First-run setup:</strong> No user accounts exist yet.{' '}
                  <button
                    type="button"
                    onClick={() => setScreen('create-account')}
                    className="font-semibold text-primary underline"
                  >
                    Create the first workspace owner account
                  </button>{' '}
                  to persist all notes and settings to the server database.
                </span>
              </div>
            )}

            <div className="rounded-2xl border border-border bg-surface p-6 sm:p-7 shadow-xs">
              {screen === 'sign-in' && (
                <form onSubmit={handleSignIn} className="space-y-4">
                  <div>
                    <h2 className="text-xl font-bold text-on-surface">Sign in to Blocera</h2>
                    <p className="mt-1 text-xs text-on-surface-muted">
                      Enter your workspace credentials to sync your notebooks and pages.
                    </p>
                  </div>

                  <div>
                    <label htmlFor="auth-email" className="block text-xs font-medium text-on-surface mb-1">
                      Email
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      value={signInEmail}
                      onChange={(e) => setSignInEmail(e.target.value)}
                      placeholder="you@domain.com"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="auth-pwd" className="text-xs font-medium text-on-surface">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => setScreen('forgot-password')}
                        className="text-[11px] font-medium text-primary hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        id="auth-pwd"
                        type={showPwd ? 'text' : 'password'}
                        value={signInPassword}
                        onChange={(e) => setSignInPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 pr-9 text-sm text-on-surface focus:border-primary focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPwd((p) => !p)}
                        aria-label={showPwd ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-muted"
                      >
                        {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {signInError && (
                    <p role="alert" className="text-xs text-danger">
                      {signInError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-lg bg-primary py-2.5 text-xs font-semibold text-on-primary hover:opacity-95 disabled:opacity-60"
                  >
                    {submitting ? 'Signing In...' : 'Sign In'}
                  </button>

                  <p className="text-center text-xs text-on-surface-muted">
                    New to Blocera?{' '}
                    <button
                      type="button"
                      onClick={() => setScreen('create-account')}
                      className="font-semibold text-primary hover:underline"
                    >
                      Create an account
                    </button>
                  </p>
                </form>
              )}

              {screen === 'create-account' && (
                <form onSubmit={handleRegister} className="space-y-3.5">
                  <div>
                    <h2 className="text-xl font-bold text-on-surface">Create Account</h2>
                    <p className="mt-1 text-xs text-on-surface-muted">
                      Set up your personal or team Blocera workspace backed by persistent storage.
                    </p>
                  </div>

                  <div>
                    <label htmlFor="reg-name" className="block text-xs font-medium mb-1">
                      Full Name
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Abhinandan"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-email" className="block text-xs font-medium mb-1">
                      Work or Student Email
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="name@university.edu"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-pwd" className="block text-xs font-medium mb-1">
                      Password (8+ chars, 1 number)
                    </label>
                    <input
                      id="reg-pwd"
                      type="password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-confirm" className="block text-xs font-medium mb-1">
                      Confirm Password
                    </label>
                    <input
                      id="reg-confirm"
                      type="password"
                      value={regConfirm}
                      onChange={(e) => setRegConfirm(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-on-surface-muted cursor-pointer">
                    <input
                      type="checkbox"
                      checked={regTerms}
                      onChange={(e) => setRegTerms(e.target.checked)}
                      className="h-4 w-4 rounded accent-primary"
                    />
                    I accept the Blocera Terms of Service & Privacy Policy
                  </label>

                  {regError && (
                    <p role="alert" className="text-xs text-danger">
                      {regError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-lg bg-primary py-2.5 text-xs font-semibold text-on-primary disabled:opacity-60"
                  >
                    {submitting ? 'Creating Account...' : 'Create Account'}
                  </button>

                  <p className="text-center text-xs text-on-surface-muted">
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => setScreen('sign-in')}
                      className="font-semibold text-primary hover:underline"
                    >
                      Sign in
                    </button>
                  </p>
                </form>
              )}

              {screen === 'forgot-password' && (
                <div className="space-y-4">
                  <h2 className="text-xl font-bold text-on-surface">Reset Password</h2>
                  <p className="text-xs text-on-surface-muted">
                    {supabaseEnabled
                      ? 'Enter your email address and Supabase will send you a password recovery link.'
                      : 'Enter your account email to generate a time-limited reset token.'}
                  </p>
                  {forgotSent ? (
                    <div className="rounded-xl border border-success/40 bg-success/10 p-4 text-xs space-y-2">
                      <p className="font-semibold text-on-surface">
                        {supabaseEnabled ? 'Recovery email sent' : 'Reset token issued'}
                      </p>
                      <p className="text-on-surface-muted">
                        {supabaseEnabled
                          ? `Check ${forgotEmail} for your Supabase recovery link. Opening it will bring you right back to Choose New Password.`
                          : capabilities.smtpConfigured
                            ? 'Check your inbox for your password reset token.'
                            : 'SMTP_URL is not configured yet, so the generated reset token is pre-filled for you below.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setScreen('reset-password')}
                        className="rounded-lg bg-primary px-3 py-1.5 font-semibold text-on-primary"
                      >
                        Open Reset Form
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleForgotSubmit} className="space-y-3">
                      <input
                        type="email"
                        required
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                      />
                      {forgotError && (
                        <p role="alert" className="text-xs text-danger">
                          {forgotError}
                        </p>
                      )}
                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full rounded-lg bg-primary py-2.5 text-xs font-semibold text-on-primary disabled:opacity-60"
                      >
                        {submitting ? 'Sending...' : 'Send Reset Instructions'}
                      </button>
                    </form>
                  )}
                  <button
                    type="button"
                    onClick={() => setScreen('sign-in')}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Back to Sign In
                  </button>
                </div>
              )}

              {screen === 'reset-password' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-bold text-on-surface">Choose New Password</h2>
                    <button
                      type="button"
                      onClick={() => setResetExpiredPreview((p) => !p)}
                      className="text-[11px] font-medium text-primary hover:underline"
                    >
                      {resetExpiredPreview ? 'Show Active Form' : 'Preview Expired Link'}
                    </button>
                  </div>

                  {resetExpiredPreview ? (
                    <div className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-xs space-y-2">
                      <div className="flex items-center gap-2 font-semibold text-warning">
                        <AlertTriangle className="h-4 w-4" />
                        Reset link expired
                      </div>
                      <p className="text-on-surface-muted">
                        This password reset token has expired for your security. Request a fresh link to continue.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setResetExpiredPreview(false);
                          setScreen('forgot-password');
                        }}
                        className="rounded-lg bg-primary px-3 py-1.5 font-semibold text-on-primary"
                      >
                        Request New Link
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleResetSubmit} className="space-y-3">
                      {!supabaseRecoveryReady && (
                        <input
                          type="text"
                          value={resetToken}
                          onChange={(e) => setResetToken(e.target.value)}
                          placeholder={supabaseEnabled ? 'Or paste recovery token' : 'Reset token'}
                          className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs"
                        />
                      )}
                      <input
                        type="password"
                        value={resetPwd}
                        onChange={(e) => setResetPwd(e.target.value)}
                        placeholder="New password (8+ characters)"
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                      />
                      <input
                        type="password"
                        value={resetConfirm}
                        onChange={(e) => setResetConfirm(e.target.value)}
                        placeholder="Confirm new password"
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                      />
                      {resetError && (
                        <p role="alert" className="text-xs text-danger">
                          {resetError}
                        </p>
                      )}
                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full rounded-lg bg-primary py-2.5 text-xs font-semibold text-on-primary disabled:opacity-60"
                      >
                        {submitting ? 'Updating...' : 'Update Password'}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {screen === 'verify-email' && (
                <div className="text-center space-y-4 py-2">
                  <MailCheck className="mx-auto h-10 w-10 text-primary" />
                  <h2 className="text-xl font-bold text-on-surface">Verify your email</h2>
                  <p className="text-xs text-on-surface-muted">
                    {supabaseEnabled
                      ? `Supabase sent a confirmation email to ${verifyEmailAddr || regEmail || 'your inbox'}. Click the link in your email or enter the 6-digit code below.`
                      : capabilities.smtpConfigured
                        ? `We sent a verification code to ${regEmail || 'your inbox'}.`
                        : `SMTP_URL is not configured yet. Your generated verification code is ready below for ${regEmail || 'your account'}.`}
                  </p>
                  {supabaseEnabled && !verifyEmailAddr && !regEmail && (
                    <input
                      type="email"
                      value={verifyEmailAddr}
                      onChange={(e) => setVerifyEmailAddr(e.target.value)}
                      placeholder="Registered email address"
                      aria-label="Registered email address"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-center"
                    />
                  )}
                  <input
                    type="text"
                    value={verifyToken}
                    onChange={(e) => setVerifyToken(e.target.value)}
                    placeholder={supabaseEnabled ? '6-digit verification code' : 'Verification code'}
                    aria-label="Email verification code"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-center"
                  />
                  {verifyError && (
                    <p role="alert" className="text-xs text-danger">
                      {verifyError}
                    </p>
                  )}
                  <div className="flex flex-col gap-2 pt-2">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleVerifyEmail}
                      className="w-full rounded-lg bg-primary py-2.5 text-xs font-semibold text-on-primary disabled:opacity-60"
                    >
                      {submitting ? 'Verifying...' : 'Verify & Continue to Onboarding'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const supabase = getSupabaseBrowserClient();
                        const targetEmail = (verifyEmailAddr || regEmail || signInEmail).trim();
                        if (supabaseEnabled && supabase) {
                          if (!targetEmail) {
                            setVerifyError('Enter your email address above before resending.');
                            return;
                          }
                          const { error } = await supabase.auth.resend({
                            type: 'signup',
                            email: targetEmail,
                          });
                          if (error) {
                            setVerifyError(toFriendlyAuthError(error.message));
                            return;
                          }
                          pushToast(`Resent Supabase confirmation email to ${targetEmail}`, 'success');
                          return;
                        }

                        const res = await apiFetch<{
                          ok: boolean;
                          delivery?: { previewToken?: string };
                        }>('/api/auth/verify-email', {
                          method: 'POST',
                          body: { action: 'resend' },
                        });
                        if (res.ok) {
                          if (res.data?.delivery?.previewToken) {
                            setVerifyToken(res.data.delivery.previewToken);
                          }
                          pushToast('Fresh verification code issued', 'success');
                        }
                      }}
                      className="w-full rounded-lg border border-border py-2 text-xs font-medium text-on-surface"
                    >
                      Resend Verification Email
                    </button>
                  </div>
                </div>
              )}

              {screen === 'onboarding-1' && (
                <div className="space-y-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                    Step 1 of 4 · Welcome
                  </p>
                  <h2 className="text-xl font-bold text-on-surface">Welcome to Blocera</h2>
                  <p className="text-xs leading-relaxed text-on-surface-muted">
                    Let’s configure your workspace in under 30 seconds so your notebooks, templates, and editor match how you work.
                  </p>
                  <button
                    type="button"
                    onClick={() => setScreen('onboarding-2')}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-2.5 text-xs font-semibold text-on-primary"
                  >
                    Get Started
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {screen === 'onboarding-2' && (
                <div className="space-y-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                    Step 2 of 4 · Workspace
                  </p>
                  <h2 className="text-xl font-bold text-on-surface">Name your workspace</h2>
                  <input
                    type="text"
                    value={wsTitle}
                    onChange={(e) => setWsTitle(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    {(['University', 'Engineering', 'Creator', 'Team'] as const).map((useCase) => (
                      <button
                        key={useCase}
                        type="button"
                        onClick={() => setWsUseCase(useCase)}
                        className={cn(
                          'rounded-lg border p-2.5 text-xs font-medium',
                          wsUseCase === useCase
                            ? 'border-primary bg-primary-container text-on-primary-container font-semibold'
                            : 'border-border'
                        )}
                      >
                        {useCase}
                      </button>
                    ))}
                  </div>
                  <div className="flex justify-between gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setScreen('onboarding-1')}
                      className="rounded-lg border border-border px-4 py-2 text-xs font-medium"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={() => setScreen('onboarding-3')}
                      className="rounded-lg bg-primary px-5 py-2 text-xs font-semibold text-on-primary"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}

              {screen === 'onboarding-3' && (
                <div className="space-y-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                    Step 3 of 4 · Personalize
                  </p>
                  <h2 className="text-xl font-bold text-on-surface">Choose your starting theme</h2>
                  <div className="grid grid-cols-2 gap-3">
                    {(['light', 'dark'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setOnboardTheme(mode)}
                        className={cn(
                          'rounded-xl border p-4 text-left capitalize text-xs font-semibold',
                          onboardTheme === mode
                            ? 'border-primary bg-primary-container text-on-primary-container'
                            : 'border-border'
                        )}
                      >
                        {mode} Theme
                      </button>
                    ))}
                  </div>
                  <div className="flex justify-between gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setScreen('onboarding-2')}
                      className="rounded-lg border border-border px-4 py-2 text-xs font-medium"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={() => setScreen('onboarding-4')}
                      className="rounded-lg bg-primary px-5 py-2 text-xs font-semibold text-on-primary"
                    >
                      Continue
                    </button>
                  </div>
                </div>
              )}

              {screen === 'onboarding-4' && (
                <div className="text-center space-y-4 py-2">
                  <CheckCircle2 className="mx-auto h-10 w-10 text-success" />
                  <h2 className="text-xl font-bold text-on-surface">You’re ready to build</h2>
                  <p className="text-xs text-on-surface-muted">
                    Workspace <strong className="text-on-surface">{wsTitle}</strong> is configured for {wsUseCase} with {onboardTheme} mode.
                  </p>
                  <button
                    type="button"
                    onClick={handleCompleteOnboarding}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-2.5 text-xs font-semibold text-on-primary"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Enter Workspace Dashboard
                  </button>
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
