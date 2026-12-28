'use client';
import { studentError } from '@/lib/user-errors';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { sanitizeNextPath } from '@/lib/constants';
import { isReturnDestination } from '@/lib/after-onboarding';
import { getCaptchaToken } from '@/lib/turnstile';
import { toast } from 'sonner';
import { Eye, EyeOff } from 'lucide-react';
import { useTrackAction } from '@/hooks/use-track-action';

/** Reusable login/signup form. `mode` controls which action runs on submit. */
export default function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = createClient();
  const trackAction = useTrackAction();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  // Signup succeeded but Supabase issued no session — email confirmation is on.
  const [awaitingConfirm, setAwaitingConfirm] = useState(false);
  // Shown inline as well as in a toast: a toast that has already faded leaves
  // someone staring at a form with no idea why nothing happened.
  const [formError, setFormError] = useState<string | null>(null);

  // Same-site only — see sanitizeNextPath (open-redirect guard).
  const nextPath = sanitizeNextPath(searchParams.get('next'));
  // Carry an explicit destination across the login <-> sign-up switch, so
  // someone who arrived from a case ("Sign up to use voice", a locked case…)
  // still lands back on that case whichever form they finish on. (2026-10-07)
  const nextQuery = searchParams.get('next') ? `?next=${encodeURIComponent(nextPath)}` : '';
  const backToCase = isReturnDestination(nextPath) && nextPath.startsWith('/cases/');

  async function handleGoogleSignIn() {
    setIsLoading(true);
    const origin = window.location.origin;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(nextPath)}` },
    });
    if (error) {
      toast.error(studentError(error));
      setIsLoading(false);
    }
  }

  async function handleLinkedInSignIn() {
    setIsLoading(true);
    const origin = window.location.origin;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'linkedin_oidc',
      options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(nextPath)}` },
    });
    if (error) {
      toast.error(studentError(error));
      setIsLoading(false);
    }
  }

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsLoading(true);

    try {
      // Supabase's CAPTCHA protection covers sign-in, sign-up AND password
      // reset — not only anonymous sign-in. Once it is enabled in the
      // dashboard, a call without a token is rejected outright, so these two
      // must carry one or the toggle takes down signup and login for everyone.
      // Fetched fresh per call: Turnstile tokens are single-use, and reusing
      // one across two calls returns `timeout-or-duplicate`.
      // Resolves to undefined when Turnstile is not configured, in which case
      // the options object is omitted entirely and behaviour is unchanged.
      const captchaToken = await getCaptchaToken();

      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
            ...(captchaToken ? { captchaToken } : {}),
          },
        });
        if (error) throw error;

        // When email confirmation is required, signUp returns a user but NO
        // session. Navigating to `nextPath` here sent an unconfirmed visitor to
        // /dashboard with no session — which used to bounce to /login and now
        // renders the guest dashboard, so it reads as "I signed up and got
        // logged in as a stranger". Only navigate when a session actually
        // exists; otherwise hold them on a confirm-your-email screen.
        if (!data.session) {
          setAwaitingConfirm(true);
          trackAction('complete_signup', 'lifecycle', 'email (awaiting confirm)');
          return;
        }
        trackAction('complete_signup', 'lifecycle', 'email');
        toast.success('Account created.');
        router.push(nextPath);
        router.refresh();
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
          ...(captchaToken ? { options: { captchaToken } } : {}),
        });
        if (error) throw error;
        router.push(nextPath);
        router.refresh();
      }
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Authentication failed';
      // Supabase deliberately returns the SAME "Invalid login credentials" for
      // a wrong password and an email that has no account — otherwise anyone
      // could probe which addresses are registered. We cannot tell them apart,
      // and should not try. What we can do is stop implying the password is
      // the problem, and point at sign-up as the likely fix.
      const friendly =
        /invalid login credentials/i.test(raw)
          ? "That email and password don't match an account. If you haven't signed up yet, create one below."
          : /email not confirmed/i.test(raw)
          ? 'Please confirm your email first — check your inbox for the link we sent.'
          : studentError(err);
      toast.error(friendly);
      setFormError(friendly);
    } finally {
      setIsLoading(false);
    }
  }

  if (awaitingConfirm) {
    return (
      <div className="rounded-xl border border-primary/20 bg-card p-6 text-center">
        <h2 className="text-lg font-bold text-foreground">Confirm your email</h2>
        <p className="mx-auto mt-2 max-w-xs text-[13px] leading-relaxed text-muted-foreground">
          We sent a link to <span className="font-medium text-foreground">{email}</span>.{' '}
          {backToCase
            ? 'Open it on this device — it activates your account and brings you straight back to your case.'
            : 'Open it on this device to activate your account and sign in.'}
        </p>
        <p className="mt-4 text-[12px] text-muted-foreground/80">
          Wrong address?{' '}
          <button
            onClick={() => {
              setAwaitingConfirm(false);
              setFormError(null);
            }}
            className="font-medium text-primary underline underline-offset-2"
          >
            Use a different email
          </button>
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Google OAuth button */}
      <button
        type="button"
        onClick={handleGoogleSignIn}
        disabled={isLoading}
        className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-muted disabled:opacity-60"
      >
        <GoogleIcon />
        Continue with Google
      </button>

      {/* LinkedIn OAuth button */}
      <button
        type="button"
        onClick={handleLinkedInSignIn}
        disabled={isLoading}
        className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-muted disabled:opacity-60"
      >
        <LinkedInIcon />
        Continue with LinkedIn
      </button>

      {/* Divider */}
      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t border-border" />
        </div>
        <div className="relative flex justify-center">
          <span className="bg-card px-3 text-xs text-muted-foreground uppercase tracking-wide">
            or with email
          </span>
        </div>
      </div>

      {/* Email/password form */}
      <form onSubmit={handleEmailSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="email" className="text-sm font-medium text-foreground">
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-lg border border-border bg-background px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="password" className="text-sm font-medium text-foreground">
              Password
            </label>
            {mode === 'login' && (
              <Link
                href="/forgot-password"
                className="text-sm font-medium text-primary hover:text-primary/80"
              >
                Forgot password?
              </Link>
            )}
          </div>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              className="w-full rounded-lg border border-border bg-background px-4 py-2.5 pr-10 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              title={showPassword ? 'Hide password' : 'Show password'}
              className="absolute inset-y-0 right-0 flex items-center pr-3 text-muted-foreground hover:text-foreground"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {formError && (
          <p className="rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2 text-[13px] leading-relaxed text-destructive">
            {formError}
            {mode === 'login' && /don't match an account/.test(formError) && (
              <>
                {' '}
                <Link href={`/signup${nextQuery}`} className="font-medium underline underline-offset-2">
                  Sign up
                </Link>
              </>
            )}
          </p>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="btn-primary flex w-full items-center justify-center rounded-lg px-4 py-2.5 text-sm font-medium disabled:opacity-60"
        >
          {isLoading ? 'Please wait…' : mode === 'login' ? 'Login' : 'Create account'}
        </button>
      </form>

      {/* Switch mode link */}
      <p className="text-center text-sm text-muted-foreground">
        {mode === 'login' ? (
          <>
            Don&apos;t have an account?{' '}
            <Link href={`/signup${nextQuery}`} className="text-sm font-medium text-primary hover:text-primary/80">
              Sign up
            </Link>
          </>
        ) : (
          <>
            Already have an account?{' '}
            <Link href={`/login${nextQuery}`} className="text-sm font-medium text-primary hover:text-primary/80">
              Login
            </Link>
          </>
        )}
      </p>
    </div>
  );
}

/** Google G logo SVG icon. */
function GoogleIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.99.66-2.25 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.83z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" fill="#EA4335" />
    </svg>
  );
}

/** LinkedIn logo SVG icon. */
function LinkedInIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.07 2.07 0 1 1 0-4.14 2.07 2.07 0 0 1 0 4.14zM7.12 20.45H3.55V9h3.57v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z"
        fill="#0A66C2"
      />
    </svg>
  );
}
