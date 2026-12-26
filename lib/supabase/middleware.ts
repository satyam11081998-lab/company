import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { PUBLIC_ROUTES, AUTH_ROUTES, isPreviewPath, sanitizeNextPath } from '@/lib/constants';
import {
  detectRegion,
  intlDestination,
  isCrawler,
  isIndiaLearnPath,
  isIntlMarket,
  isIndiaOnlyPath,
  isMarket,
  MARKET_STAMP_COOKIE,
  REGION_COOKIE,
  REGION_HEADER,
  TZ_COOKIE,
  type Market,
} from '@/lib/market';
import { ensureUserMarket } from '@/lib/market-server';
import { createServiceClient } from '@/lib/supabase/service';
import { isReturnDestination } from '@/lib/after-onboarding';
import { ADMIN_LOGIN_PATH, isStaffPath } from '@/lib/staff-paths';

/* ── International markets (2026-09-25) ─────────────────────────────────────
 * Every page request is placed in a market BEFORE anything renders:
 *   - logged-out visitor → detectRegion(IP country, timezone cookie)
 *   - logged-in account  → users.market (stamped once, then locked)
 * The result is written to the `x-mece-region` REQUEST header (always
 * overwritten, so a client-sent value is never trusted) and to the readable
 * `mece_rg` cookie that <RegionProbe/> checks.
 *
 * Humans in a non-India market are routed from the India marketing pages to
 * their twins ('/' → '/us', '/pricing' → '/us/pricing') and away from the
 * India-only product surfaces. Crawlers are NEVER geo-routed — see isCrawler().
 */
const REGION_COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days
const STAMP_COOKIE_MAX_AGE = 60 * 60 * 12;       // re-verify the account's market twice a day

function readTz(request: NextRequest): string | null {
  const raw = request.cookies.get(TZ_COOKIE)?.value;
  if (!raw) return null;
  try { return decodeURIComponent(raw); } catch { return raw; }
}

function setRegionCookie(res: NextResponse, value: string) {
  res.cookies.set(REGION_COOKIE, value, {
    path: '/',
    maxAge: REGION_COOKIE_MAX_AGE,
    sameSite: 'lax',
    httpOnly: false, // <RegionProbe/> reads it
    secure: process.env.NODE_ENV === 'production',
  });
}

/* ── Static logged-out copy of the learning pages (2026-10-07) ────────────
 * app/learn-static prerenders the Casebook pages and the MECE framework guide
 * at build time with the logged-out chrome. Requests WITHOUT a session cookie
 * are rewritten there (see the public early-exit below), so crawlers and
 * logged-out readers cost no server render. The bare /learn/casebook (a
 * redirect to the first page) is not mirrored and stays live.
 */
const STATIC_LEARN_PREFIX = '/learn-static';

function staticLearnPath(pathname: string): string | null {
  if (pathname === '/learn/mece-framework') return `${STATIC_LEARN_PREFIX}/mece-framework`;
  if (pathname.startsWith('/learn/casebook/') && pathname.length > '/learn/casebook/'.length) {
    return STATIC_LEARN_PREFIX + pathname.slice('/learn'.length);
  }
  return null;
}

/** Redirect that keeps any auth cookies the session refresh just rotated. */
function redirectKeepingCookies(url: URL, from: NextResponse | null): NextResponse {
  const res = NextResponse.redirect(url);
  from?.cookies.getAll().forEach((c) => res.cookies.set(c));
  return res;
}

/**
 * Refresh the Supabase session on every request and guard protected routes.
 * Public routes are allowed without auth; everything else redirects to /login.
 */
export async function updateSession(request: NextRequest) {
  // Propagate the current pathname to Server Components via a REQUEST header.
  // The (app) layout reads this with next/headers `headers()` to run the
  // onboarding gate. It MUST live on the request — a response header is NOT
  // visible to RSC `headers()`, which is why the gate was previously fragile.
  const pathname = request.nextUrl.pathname;

  // The static copy lives at /learn-static/... but is only ever served under
  // its real /learn/... URL (rewrite below). A direct request for it is sent
  // to the real URL, so the copy never exists as a second, indexable address.
  if (pathname === STATIC_LEARN_PREFIX || pathname.startsWith(STATIC_LEARN_PREFIX + '/')) {
    const url = request.nextUrl.clone();
    url.pathname = '/learn' + pathname.slice(STATIC_LEARN_PREFIX.length);
    return NextResponse.redirect(url, 308);
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-pathname', pathname);

  // Visitor placement from request signals. Overwrites any client-sent value.
  const bot = isCrawler(request.headers.get('user-agent'));
  const visitor = detectRegion({
    ipCountry: request.headers.get('x-vercel-ip-country'),
    timeZone: readTz(request),
  });
  requestHeaders.set(REGION_HEADER, visitor.market);

  // Early exit: if the route is public AND no session cookie exists,
  // skip Supabase entirely — no need to refresh a session that doesn't exist.
  // This avoids the getUser() network call that can cause MIDDLEWARE_INVOCATION_TIMEOUT
  // on Vercel when Supabase is slow or in a distant region.
  const isPublic = PUBLIC_ROUTES.some((route) => pathname === route || pathname.startsWith(route + '/'));
  const hasSession = request.cookies.getAll().some(c => c.name.startsWith('sb-'));

  if (isPublic && !hasSession) {
    // Geo-route logged-out HUMANS off the India marketing pages / India-only
    // surfaces. Crawlers see every URL as it is (hreflang joins the twins).
    if (!bot && isIntlMarket(visitor.market)) {
      // India learning pages go to their US Learn twin (or the hub); see intlDestination.
      const twin = intlDestination(pathname, false);
      if (twin) {
        const url = request.nextUrl.clone();
        url.pathname = twin;
        const res = NextResponse.redirect(url);
        setRegionCookie(res, `${visitor.market}.${visitor.basis}`);
        return res;
      }
    }
    // Static logged-out copy of the learning pages (2026-10-07). No session
    // cookie = nothing personal to render, so serve the page prerendered at
    // build time (app/learn-static) instead of a fresh server render. Only for
    // visitors placed in India: that is the chrome the copy carries, and the
    // only placement there is while the international site is off.
    const staticPath = visitor.market === 'IN' ? staticLearnPath(pathname) : null;
    if (staticPath) {
      const url = request.nextUrl.clone();
      url.pathname = staticPath;
      const rewritten = NextResponse.rewrite(url);
      if (!bot) setRegionCookie(rewritten, `${visitor.market}.${visitor.basis}`);
      return rewritten;
    }
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    response.headers.set('x-pathname', pathname);
    if (!bot) setRegionCookie(response, `${visitor.market}.${visitor.basis}`);
    return response;
  }

  let supabaseResponse = NextResponse.next({ request: { headers: requestHeaders } });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL as string,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request: { headers: requestHeaders } });
          cookiesToSet.forEach(({ name, value, options }) => supabaseResponse.cookies.set(name, value, options));
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // ── Account market: stamp once, then honour the lock ─────────────────
  // `mece_mkt=<userId>:<market>` caches that the stamp exists so this costs
  // one users read per browser per 12h, not one per request. Fails OPEN to
  // the visitor's detected region: a bookkeeping hiccup must never block a
  // page — money decisions re-read the account server-side at checkout.
  let accountMarket: Market | null = null;
  // /upgrade picks a price list, so it never trusts the 12h cache: it reads the
  // account's market fresh (one query, on a rarely-visited page).
  const isUpgradePage = pathname === '/upgrade';
  if (user) {
    const cached = request.cookies.get(MARKET_STAMP_COOKIE)?.value || '';
    const [cachedUid, cachedMk] = cached.split(':');
    if (!isUpgradePage && cachedUid === user.id && isMarket(cachedMk)) {
      accountMarket = cachedMk;
    } else if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      try {
        const r = await ensureUserMarket(createServiceClient(), user.id, {
          ipCountry: request.headers.get('x-vercel-ip-country'),
          timeZone: readTz(request),
        });
        if (r.ok && r.market) {
          accountMarket = r.market;
          supabaseResponse.cookies.set(MARKET_STAMP_COOKIE, `${user.id}:${r.market}`, {
            path: '/', maxAge: STAMP_COOKIE_MAX_AGE, sameSite: 'lax', httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
          });
        }
      } catch (e) {
        console.error('[middleware] market stamp failed (fail-open):', e);
      }
    }
  }
  const effectiveMarket: Market = accountMarket ?? visitor.market;
  if (!bot) {
    setRegionCookie(supabaseResponse, accountMarket ? `${accountMarket}.acct` : `${visitor.market}.${visitor.basis}`);
  }

  // International accounts (and logged-out international humans that reach
  // here with a stale session cookie) never land on the India marketing pages
  // or the India-only surfaces. India learning pages → the US Learn twin (or
  // hub); other India-only surfaces → the practice hub (signed in) or /us.
  if (!bot && isIntlMarket(effectiveMarket)) {
    // "/" for a signed-in user is the dashboard rewrite (guest mode) — leave it.
    const rootWithUser = pathname === '/' && !!user && process.env.NEXT_PUBLIC_GUEST_MODE === 'true';
    const dest = rootWithUser ? null : intlDestination(pathname, !!user);
    if (dest) {
      const url = request.nextUrl.clone();
      url.pathname = dest;
      if (isIndiaOnlyPath(pathname) && !isIndiaLearnPath(pathname)) url.search = '';
      return redirectKeepingCookies(url, supabaseResponse);
    }
  }

  const isAuthPage = AUTH_ROUTES.includes(pathname);
  // Guest-previewable app routes (dashboard/practice/cases/leaderboard). These
  // are NOT in PUBLIC_ROUTES so the onboarding gate below still fires for
  // logged-in users; they only relax the "guest → /login" bounce so logged-out
  // visitors can browse a read-only preview.
  const isPreview = isPreviewPath(pathname);

  if (!user && !isPublic && !isPreview) {
    const loginUrl = request.nextUrl.clone();
    // Staff areas (admin console, CRM) have their own sign-in (2026-10-09).
    if (isStaffPath(pathname)) {
      loginUrl.pathname = ADMIN_LOGIN_PATH;
      loginUrl.search = '';
      loginUrl.searchParams.set('next', pathname + request.nextUrl.search);
      return NextResponse.redirect(loginUrl);
    }
    loginUrl.pathname = '/login';
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // If logged in and on auth pages, push them into the app.
  //
  // GUEST MODE (0045): anonymous users are EXEMPT. A guest holds a session, so
  // this bounced them straight back to /dashboard the instant they clicked
  // "Log in" — making the link a silent no-op loop. But a guest going to
  // /login is entirely legitimate: they are telling us they already have a
  // real account. They must be allowed to reach the form.
  //
  // An explicit, same-site ?next= wins (2026-10-08): the US pricing page sends
  // "Get Pro" to /signup with the selected checkout path, and a signed-in visitor was
  // bounced to /dashboard instead of the checkout they clicked for.
  if (user && !user.is_anonymous && isAuthPage) {
    const wanted = sanitizeNextPath(request.nextUrl.searchParams.get('next'), '/dashboard');
    const dest = /^\/(login|signup)(\/|\?|$)/.test(wanted) ? '/dashboard' : wanted;
    return NextResponse.redirect(new URL(dest, request.nextUrl.origin));
  }

  // ── Onboarding gate ──────────────────────────────────────────────────
  // Runs HERE, in middleware, because `pathname` is 100% reliable on the
  // request. The previous gate lived in the (app) layout and read the path
  // via headers() — that proved unreliable on Vercel and caused an infinite
  // redirect loop → 503 blank page for not-yet-onboarded users. We skip API
  // and auth routes (they must not be redirected to an HTML page).
  // /session-conflict is exempt: the (app) layout redirects here when another
  // device holds the account, and it lives OUTSIDE the (app) group. Without
  // this carve-out a not-yet-onboarded user would ping-pong
  // /session-conflict -> /onboarding -> /session-conflict forever.
  // Guest (anonymous auth) users skip the onboarding gate entirely — they have
  // no onboarding_completed_at and would infinite-redirect to /onboarding.
  // GUEST MODE (0045): "/" is in PUBLIC_ROUTES, so it normally skips this gate.
  // But "/" is rewritten to the dashboard for any signed-in user (see below),
  // and a half-onboarded real user must not be shown a dashboard — they must
  // still be sent to /onboarding. So "/" opts INTO the gate whenever a session
  // exists. Logged-out "/" is untouched and stays static.
  //
  // Gated on the same flag as the rewrite it exists to protect: with guest mode
  // off there is no rewrite, so opting "/" into the gate would only add a users
  // query and a behaviour change to every logged-in homepage hit for no reason.
  const isRootWithUser =
    pathname === '/' && !!user && process.env.NEXT_PUBLIC_GUEST_MODE === 'true';
  if (
    user && !user.is_anonymous && (!isPublic || isRootWithUser) &&
    !pathname.startsWith('/api') &&
    !pathname.startsWith('/auth') &&
    !pathname.startsWith('/session-conflict')
  ) {
    const onOnboarding = pathname === '/onboarding' || pathname.startsWith('/onboarding/');
    const { data: profile } = await supabase
      .from('users')
      .select('onboarding_completed_at, is_admin')
      .eq('id', user.id)
      .maybeSingle();
    // A dedicated admin account (separate admin sign-in, 2026-10-09) never
    // does learner onboarding, so it is not sent there from the staff areas.
    const onboarded = !!profile?.onboarding_completed_at || (!!profile?.is_admin && isStaffPath(pathname));

    if (!onboarded && !onOnboarding) {
      const url = request.nextUrl.clone();
      url.pathname = '/onboarding';
      url.search = '';
      // A guest who just signed up to see their score is on their way to
      // /results/<id> (or /cases/<id>, where the answer waits to be scored).
      // Carry that through onboarding instead of dropping it: the form sends
      // them there when they finish. See lib/after-onboarding.ts.
      if (isReturnDestination(pathname)) url.searchParams.set('next', pathname);
      return NextResponse.redirect(url);
    }
    if (onboarded && onOnboarding) {
      // Already onboarded (a second tab, Back, a refresh just after finishing):
      // still honour where they were going rather than the dashboard.
      const next = request.nextUrl.searchParams.get('next');
      const url = request.nextUrl.clone();
      url.pathname = isReturnDestination(next) ? next : '/dashboard';
      url.search = '';
      return NextResponse.redirect(url);
    }
  }

  // ── Guests are confined to the guest surface ─────────────────────────
  // GUEST MODE (0045). An anonymous session is a real session, so without this
  // every authenticated page — leaderboard, profile, upgrade, cheat sheet,
  // deck vault, resume, GD briefs, skeletons — opens for someone who has never
  // given us an email. Hiding the nav links was not enough; a typed URL, a
  // stale tab or a shared link still got in.
  //
  // Done HERE rather than per page deliberately: eight pages today, and the
  // ninth one somebody adds next month would silently be exposed. One
  // allowlist, one place, and new routes are closed by default.
  //
  // What a guest may reach: the dashboard (their whole product surface), an
  // individual case (to solve it), the free casebook, the auth pages (to
  // convert), plus everything already public. Results and onboarding are listed
  // because a guest becomes non-anonymous mid-flight on conversion and may
  // arrive a beat before the session refreshes.
  // REMOVED (2026-08-10, owner spec): the guest allowlist that redirected
  // anonymous users off every authenticated page. The answer to "a guest opened
  // /practice" is now an overlay — they SEE the real questions, blurred, with
  // "Log in to continue" over them — not a redirect that hides the product.
  // Redirecting taught them nothing; the overlay shows exactly what an account
  // buys. The real boundary is unchanged and lives where it always did:
  // lib/access.ts and services/access_guard.py still refuse a guest on any
  // non-daily case, and assert_can_submit still gates scoring.

  // International accounts (guests included) get the USD/EUR checkout at the
  // SAME URL, after the onboarding gate above has had its say: /upgrade
  // is rewritten to the separate /upgrade/intl route (its own JS chunk, so the
  // India checkout and its rupee table are never downloaded). Decided only on
  // a fresh account read (above) — never on the visitor's IP.
  if (isUpgradePage && user && accountMarket && isIntlMarket(accountMarket)) {
    const url = request.nextUrl.clone();
    url.pathname = '/upgrade/intl';
    const rewritten = NextResponse.rewrite(url, { request: { headers: requestHeaders } });
    supabaseResponse.cookies.getAll().forEach((cookie) => rewritten.cookies.set(cookie));
    rewritten.headers.set('x-pathname', pathname);
    return rewritten;
  }


  // ── "/" serves the dashboard, without changing the URL ───────────────
  // GUEST MODE (0045). The owner's requirement is that mece.in IS the
  // dashboard — not a landing page that forwards to /dashboard. A client-side
  // router.push() would have satisfied neither the requirement nor the SEO
  // constraint:
  //   • the address bar would read /dashboard, which is the "marketing page +
  //     Try it now" shape that was explicitly rejected;
  //   • /dashboard -> Back -> / -> pushed forward again = the user cannot
  //     leave (a push/replace trap);
  //   • the marketing content would flash before the jump, and that shift is
  //     measured by CLS — degrading the Core Web Vitals the plan protects;
  //   • and Googlebot RENDERS JavaScript. It has no cookie, so it would take
  //     the guest branch, mint an anonymous user on every crawl, and index the
  //     rendered "/" as a bounce to a URL that is not even in the sitemap.
  //
  // A REWRITE has none of those properties. The URL stays "/", the response
  // body is the dashboard, and it is decided server-side on cookie presence.
  // Crawlers never carry a session cookie, so they fall through to the static,
  // ISR-cached "/" (revalidate = 300) with its <head>, H1, FAQ JSON-LD and
  // proof sections intact. That is the whole SEO invariant, enforced here
  // rather than hoped for in a useEffect.
  //
  // Onboarding is deliberately checked BEFORE this: a half-onboarded real user
  // must still be sent to /onboarding rather than shown a dashboard at "/".
  //
  // FLAG-GATED. This is the one change in guest mode that would otherwise fire
  // for REAL, existing users the moment it lands — it does not need an
  // anonymous session, only any session at all. Landing it on main unflagged
  // would silently change what every logged-in user sees at mece.in with no
  // preview and no way back except a revert. Behind the flag, merging to main
  // is inert and turning it on is an env var, which is also the rollback.
  if (pathname === '/' && user && process.env.NEXT_PUBLIC_GUEST_MODE === 'true') {
    const dashUrl = request.nextUrl.clone();
    dashUrl.pathname = '/dashboard';
    const rewritten = NextResponse.rewrite(dashUrl, { request: { headers: requestHeaders } });
    // CRITICAL: `supabaseResponse` carries the refreshed auth cookies written
    // by setAll() during getUser(). Returning a fresh NextResponse without
    // copying them silently drops the rotated refresh token — the documented
    // way to log every user out at random. Copy them across verbatim.
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      rewritten.cookies.set(cookie);
    });
    rewritten.headers.set('x-pathname', pathname);
    return rewritten;
  }

  // Surface the current pathname as an internal header so the (app) layout
  // (which runs after middleware) can read it via next/headers and run the
  // onboarding-gate redirect without re-parsing the URL.
  supabaseResponse.headers.set('x-pathname', pathname);
  return supabaseResponse;
}
