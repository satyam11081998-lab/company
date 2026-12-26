import { isCheckoutPath } from './intl-checkout';

/**
 * Where a brand-new account goes after onboarding (2026-10-07).
 *
 * A guest who solves a case is asked to sign up at the moment they want their
 * score. The onboarding gate (lib/supabase/middleware.ts) then sends the new,
 * not-yet-onboarded account to /onboarding before it can reach that score.
 * Only these destinations are worth carrying through that detour:
 *   /results/<id>  the score they signed up to see;
 *   /cases/<id>    the case whose finished answer is waiting to be scored;
 *   /upgrade       the checkout they clicked a paid plan for.
 * Anything else (the dashboard, "/") keeps the usual post-onboarding landing.
 *
 * Shared by middleware, the onboarding page and form. Only explicit internal
 * paths with validated segments survive. No query strings or remote URLs.
 */
export function isReturnDestination(path: string | null | undefined): path is string {
  if (typeof path !== 'string') return false;
  return path === '/upgrade' || isCheckoutPath(path) || /^\/(results|cases)\/[A-Za-z0-9_-]{1,80}$/.test(path);
}

/** sessionStorage key the solve screen parks the return path under. */
export const AFTER_ONBOARDING_KEY = 'mece:after-onboarding';
