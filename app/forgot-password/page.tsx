'use client';
import { studentError } from '@/lib/user-errors';

import { useState } from 'react';
import Link from 'next/link';
import Logo from '@/components/logo';
import { createClient } from '@/lib/supabase/client';
import { getCaptchaToken } from '@/lib/turnstile';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';

/** Forgot password page — sends a Supabase reset link via email. */
export default function ForgotPasswordPage() {
  const supabase = createClient();
  const [email, setEmail] = useState('');
  const [isSent, setIsSent] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsLoading(true);
    const origin = window.location.origin;
    // Supabase CAPTCHA protection gates password reset too. Without a token
    // here, enabling the dashboard toggle silently breaks account recovery —
    // the one flow whose users are already locked out and least able to
    // report it. Single-use, so fetched per call.
    const captchaToken = await getCaptchaToken();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${origin}/auth/callback?next=/reset-password`,
      ...(captchaToken ? { captchaToken } : {}),
    });
    setIsLoading(false);
    if (error) {
      toast.error(studentError(error));
      return;
    }
    setIsSent(true);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted px-4 py-12">
      <div className="w-full max-w-md">
        <div className="text-center">
          {/* Same full logo as Login / Sign up (was the plain word "MECE"). */}
          <Link href="/" className="inline-flex justify-center" aria-label="MECE home">
            <Logo full variant="auto" />
          </Link>
          <h1 className="mt-6 text-2xl font-semibold text-foreground">Reset your password</h1>
          <p className="mt-2 text-base text-muted-foreground">Enter the email tied to your account and we&apos;ll send you a reset link.</p>
        </div>
        <div className="mt-8 rounded-lg border border-border bg-card p-6 shadow-sm sm:p-8">
          {isSent ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-success/10 text-success">✓</div>
              <p className="text-base text-foreground/80">Check your email for a reset link.</p>
              <Link href="/login" className="inline-block text-base font-medium text-primary hover:underline">Back to login</Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
              </div>
              <Button type="submit" disabled={isLoading} className="h-11 w-full bg-primary text-primary-foreground hover:bg-primary-hover">
                {isLoading ? 'Sending…' : 'Send reset link'}
              </Button>
              <Link href="/login" className="block text-center text-base font-medium text-muted-foreground hover:underline">Back to login</Link>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
