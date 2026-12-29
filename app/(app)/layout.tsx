import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import AppNav from '@/components/app-nav';
import { UserProvider } from '@/components/user-context';
import MobileBottomNav from '@/components/mobile-bottom-nav';
import Footer from '@/components/footer';
import IrisLauncher from '@/components/feedback/feedback-launcher';
import GuestChrome from '@/components/guest/guest-chrome';
import { getCachedAuthUser, getCachedUserRow, getCachedSessionId } from '@/lib/supabase/auth-cached';
import { createServiceClient } from '@/lib/supabase/service';
import { touchSession } from '@/lib/sessions';
import { isPreviewPath } from '@/lib/constants';
import type { UserRow } from '@/lib/types';
import { isIntlMarket } from '@/lib/market';
import { requestRegion } from '@/lib/market-page';
import UsPreviewBar from '@/components/admin/us-preview-bar';
import UsAppShell from '@/components/us/shell/us-app-shell';
import { usAppDisplay } from '@/components/us/shell/display-font';
import UsHeader from '@/components/us/marketing/us-header';
import UsFooter from '@/components/us/marketing/us-footer';

export const dynamic = 'force-dynamic';

/**
 * Public-content carve-out: /learn/** is listed in PUBLIC_ROUTES (middleware
 * lets unauthenticated requests through) so the Casebook is crawlable by
 * search engines and AI crawlers and readable by logged-out visitors.
 * Middleware sets `x-pathname` on the REQUEST headers, so it is reliable
 * here. Fail-safe: if the header is ever missing, guests fall back to the
 * login redirect (the pre-existing behaviour) — never the other way around.
 */
function isPublicLearnPath(pathname: string): boolean {
  return pathname === '/learn' || pathname.startsWith('/learn/');
}

/**
 * Guests may render inside the app shell for two kinds of routes:
 *   - public learn/casebook content (SEO + logged-out reading), and
 *   - the guest PREVIEW routes (dashboard/practice/cases/leaderboard) where a
 *     logged-out visitor sees a read-only teaser and every real action is gated.
 */
function isGuestViewablePath(pathname: string): boolean {
  return isPublicLearnPath(pathname) || isPreviewPath(pathname);
}

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Both calls are React.cache()-memoised → if a child page calls them again
  // during the same request, no extra Supabase round-trips fire. Cuts the
  // typical per-navigation auth cost from ~400ms to ~200ms.
  const authUser = await getCachedAuthUser();

  if (!authUser) {
    const pathname = headers().get('x-pathname') ?? '';
    // Logged-out US / Europe visitors on the preview routes keep the US
    // marketing header + footer they arrived with (2026-09-26 redesign).
    // /learn stays on the India chrome — it is India content.
    if (isPreviewPath(pathname) && isIntlMarket(requestRegion())) {
      return (
        <div className={`${usAppDisplay.variable} us-scope relative z-[1] flex min-h-screen flex-col bg-background`}>
          <UsHeader />
          <main className="w-full flex-1 overflow-x-clip">{children}</main>
          <UsFooter />
          <IrisLauncher intl />
        </div>
      );
    }
    if (isGuestViewablePath(pathname)) {
      return (
        <GuestChrome showPreviewNav={isPreviewPath(pathname)} intl={isIntlMarket(requestRegion())}>
          {children}
        </GuestChrome>
      );
    }
    redirect('/login');
  }

  // ── One active device ────────────────────────────────────────────────
  // Registers this login and bounces to /session-conflict when another
  // device already holds the account. Enforced HERE rather than in
  // middleware because this runs on the Node runtime (service-role client)
  // and leaves the existing auth + onboarding path completely untouched.
  //
  // Fail-open by design: `touchSession` swallows every error and returns
  // 'untracked' if migration 0044 hasn't run or the query fails, so a
  // bookkeeping problem can never lock a paying user out of the product.
  // Both calls below are React.cache()-memoised, so fetching the row first
  // costs nothing extra downstream.
  const userRow = await getCachedUserRow(authUser.id);

  let sessionConflict = false;
  // Demo/showcase accounts are exempt: they are handed to creators and press
  // who will open them on a phone and a laptop at the same time, and a device
  // lock mid-shoot would be the worst possible moment to enforce it.
  // Guest (anonymous auth) users are exempt alongside demo accounts: every
  // guest contends for a session row and would storm /session-conflict.
  if (process.env.SUPABASE_SERVICE_ROLE_KEY && !userRow?.is_demo && !userRow?.is_guest && !userRow?.is_admin) {
    const sessionState = await touchSession(
      createServiceClient(),
      authUser.id,
      await getCachedSessionId(),
    );
    sessionConflict = sessionState.status === 'conflict';
  }
  // redirect() throws a control-flow signal, so it must sit OUTSIDE any
  // try/catch or env guard that could swallow it.
  if (sessionConflict) redirect('/session-conflict');

  // NOTE: the onboarding redirect now lives in middleware (lib/supabase/
  // middleware.ts), where the request pathname is reliable. Doing it here via
  // headers() was unreliable on Vercel and caused a redirect loop → 503 blank
  // page for not-yet-onboarded users. Do NOT re-add a path-based redirect here.

  const fallbackUser: UserRow = {
    id: authUser.id,
    name: authUser.user_metadata?.full_name || null,
    email: authUser.email || '',
    avatar_url: authUser.user_metadata?.avatar_url || null,
    points: 0,
    created_at: new Date().toISOString(),
    subscription_tier: 'free',
    subscription_started_at: null,
    subscription_expires_at: null,
    streak_count: 0,
    streak_last_date: null,
    is_admin: false,
    is_guest: authUser.is_anonymous ?? false,
  };

  const user: UserRow = userRow ?? fallbackUser;

  // US / Europe accounts (and an admin previewing the US version) get the US
  // app shell — sidebar, utility bar, phone tabs (2026-09-26 redesign). The
  // India uses the shared menu control with its own destinations.
  if (isIntlMarket(user.market)) {
    return (
      <UserProvider initialUser={user}>
        <UsAppShell fontClassName={usAppDisplay.variable} previewBar={user.admin_preview ? <UsPreviewBar /> : null}>
          {children}
        </UsAppShell>
        <IrisLauncher exceptDashboard />
      </UserProvider>
    );
  }

  return (
    <UserProvider initialUser={user}>
      <AppNav>
      <main className="min-w-0 min-h-[calc(100vh-64px)] flex flex-col relative w-full overflow-x-clip max-w-[100vw]">
        <div className="flex-1 pb-24 xl:pb-10 min-h-[calc(100vh-3.5rem)] xl:min-h-0">
          {children}
        </div>
        <Footer className="pb-24 xl:pb-12" intl={isIntlMarket(user.market)} />
      </main>
      </AppNav>
      <MobileBottomNav />
      <IrisLauncher exceptDashboard />
    </UserProvider>
  );
}
