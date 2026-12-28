'use client';

import { IndiaSections, SectionToggle, useSectionMenu } from '@/components/section-menu';
import { Suspense, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { isReturnDestination } from '@/lib/after-onboarding';
import { useUser } from '@/components/user-context';
import ThemeToggle from '@/components/theme-toggle';
import TierBadge from '@/components/tier-badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Sparkles, Menu, X, ChevronDown } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import Logo from '@/components/logo';
import { CASEBOOK_TREE } from '@/lib/casebook/tree';
import { useIIAccess } from '@/lib/interview-intelligence/useAccess';

/** Prep Copilot is in development: keep it out of the Pro menu until it launches. */
const PREP_COPILOT_IN_NAV = false;

/**
 * The 27 Industry Primers, DERIVED from the casebook tree rather than
 * hand-listed, so adding or renaming one updates the nav automatically. A
 * hand-written copy of a 27-item list is a drift bug waiting to happen.
 *
 * Cost: this pulls lib/casebook/tree.ts (~18KB raw, ~5KB gzipped of static
 * strings) into the app shell bundle. Judged worth it against silently wrong
 * navigation; if that ever matters, the fix is to codegen this list at build
 * time, not to hand-maintain it.
 *
 * Titles carry an ordering prefix in the tree ("1 · Asset Management") which is
 * meaningful in the sidebar but noise in a menu, so it is stripped here.
 */
const INDUSTRY_PRIMERS = CASEBOOK_TREE.flatMap((section) => section.children ?? [])
  .filter((node) => node.kind === 'page' && node.slug?.startsWith('industry-primers/'))
  .map((node) => ({
    slug: node.slug as string,
    title: node.title.replace(/^\s*\d+\s*·\s*/, ''),
  }));

/**
 * Full-bleed navy navigation bar.
 * Consulting-deck aesthetic: structured, dark, precise.
 * Reads user from UserContext — no auth fetches here.
 */
export default function AppNav({ children }: { children?: React.ReactNode } = {}) {
  const { user, tier, isFree, isIntl } = useUser();
  const pathname = usePathname();
  const menu = useSectionMenu('IN');
  // Keep the whole workspace available for cases, reports and the casebook reader.
  const sections = !!children && !!user && !user.is_guest && !isIntl &&
    /^\/(dashboard|practice|history|leaderboard|gd-briefs|resume|skeletons|cheat-sheet|profile)(\/|$)/.test(pathname);

  // Logged-out header on a case page: come back to THIS case after login /
  // sign-up (and through onboarding). See lib/after-onboarding.ts.
  const caseNextQuery =
    pathname && isReturnDestination(pathname) && pathname.startsWith('/cases/')
      ? `?next=${encodeURIComponent(pathname)}`
      : '';
  const [menuOpen, setMenuOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  // Interview Intelligence: shown only to accounts II lets in (admins, test users added in
  // Admin → Interview Intelligence, and Pro once launched). Re-checked on every page load.
  const iiAccess = useIIAccess(user && !user.is_guest ? user.id : null);

  useEffect(() => setMounted(true), []);
  // Close the mobile drawer whenever the route changes.
  useEffect(() => { setMenuOpen(false); }, [pathname]);
  // Lock body scroll + close on Escape while the drawer is open.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [menuOpen]);

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(href + '/');

  // Split into a primary row (always inline on desktop) and a "More" dropdown.
  // The old flat 8-item bar overflowed and visually collided with the points/
  // avatar/upgrade cluster at common laptop widths (~1280–1366px). Five primary
  // links + a More menu fit comfortably and mirror the mobile bottom-bar "More".
  type NavLink = { href: string; label: string; active?: boolean };
  // GUEST MODE (0045, revised 2026-08-10): guests see the FULL nav. These
  // links used to be hidden because /practice bounced them, but that redirect
  // is gone — every gated surface now shows its real content behind a
  // "Log in to continue" overlay. Hiding a link tells a visitor nothing;
  // letting them look at what they cannot have yet is the argument for signing
  // up. The gates themselves are unchanged and live server-side.
  // Primary row promotes the two DESTINATION tracks a visitor is here for —
  // Industry Primers and Case Competitions — over the generic "Learn" entry
  // that used to bury them (owner decision, 2026-08-16). Learn and CV Pointer
  // Lab move to More; nothing is removed, only re-ranked.
  //
  // Neither track has a cluster-root page (see lib/casebook/tree.ts), so both
  // link to their FIRST leaf, which is the pattern Case Competitions already
  // used. The casebook sidebar then opens on that cluster.
  // Bar order: Dashboard | Practice▾ | GD Briefs▾ | Industry Primers▾ |
  // Insights | More▾. PRIMARY renders before the dropdown groups and TRAILING
  // after, which is the only way to get a link to sit on the far side of them.
  // 2026-10-06 (owner): Insights, the daily business essay, takes the slot Case
  // Competitions had; Case Competitions moves to the top of More.
  const PRIMARY_LINKS: NavLink[] = [
    { href: '/dashboard', label: 'Dashboard' },
  ];
  // International accounts (US + Europe) get the focused product: dashboard,
  // practice and the leaderboard. The India-only surfaces (casebook, primers,
  // GD, CV lab, deck vault, cheat sheet, copilot) are also refused by the
  // middleware, so hiding them here is presentation, not the gate.
  const TRAILING_LINKS: NavLink[] = isIntl ? [] : [
    { href: '/insights', label: 'Insights' },
  ];

  // Dropdown groups. Each has a HEAD link (clicking the label still navigates,
  // so the menu is a shortcut and never a dead end) plus its children.
  const PRACTICE_LINKS: NavLink[] = [
    { href: '/practice', label: 'All practice' },
    { href: '/practice?tab=scored', label: 'Cases' },
    { href: '/practice?tab=guesstimates', label: 'Guesstimates' },
    { href: '/practice?tab=attempted', label: 'Attempted' },
    // The scorecard was previously the only trace of a past attempt. This is
    // the conversation behind it — see app/(app)/history.
    { href: '/history', label: 'My conversations' },
  ];
  const GD_LINKS: NavLink[] = [
    { href: '/gd-briefs', label: 'News briefs' },
    // Topic Radar sits between the daily headlines and the abstract track: the
    // propositions a panel actually puts in front of you, each tracked across a
    // month of news. `active` is explicit so /gd-briefs/radar/* lights up Radar
    // rather than News briefs (whose href is a prefix of it).
    { href: '/gd-briefs/radar', label: 'Topic Radar', active: isActive('/gd-briefs/radar') },
    { href: '/gd-briefs/abstract', label: 'Abstract GD' },
  ];
  // Derived from the casebook tree, NOT hand-listed — 27 primers that would
  // otherwise silently drift out of sync every time one is added or renamed.
  const PRIMER_LINKS: NavLink[] = INDUSTRY_PRIMERS.map((p) => ({
    href: `/learn/casebook/${p.slug}`,
    label: p.title,
  }));
  const II_LINKS: NavLink[] = iiAccess ? [{ href: '/interview-intelligence', label: 'Interview Intelligence' }] : [];
  const MORE_LINKS: NavLink[] = isIntl ? [
    ...II_LINKS,
    { href: '/leaderboard', label: 'Leaderboard' },
    { href: '/profile', label: 'Profile' },
  ] : [
    // Case Competitions sat in the bar until 2026-10-06; it leads the More menu now.
    { href: '/learn/casebook/case-competitions/why-they-matter', label: 'Case Competitions', active: isActive('/learn/casebook/case-competitions') },
    // "Learn" owns the casebook EXCEPT Industry Primers and Case Competitions —
    // without both exclusions it would light up as active while the user is
    // plainly in one of those, and two items would look selected at once.
    { href: '/learn/casebook', label: 'Learn', active: isActive('/learn/casebook') && !isActive('/learn/casebook/case-competitions') && !isActive('/learn/casebook/industry-primers') },
    // Prep Copilot — the per-user agentic coach. Pro-only (the backend /coach
    // routes are the authoritative gate; this just hides the entry point).
    // Hidden while it is in development (owner, 2026-10-06): not sold in Pro, not in the menu.
    // /coach still opens by URL for testing. Flip PREP_COPILOT_IN_NAV when it launches.
    ...(PREP_COPILOT_IN_NAV && tier === 'pro' ? [{ href: '/coach', label: 'Prep Copilot' }] as NavLink[] : []),
    ...II_LINKS,
    // Group Discussions — live, moderated, college-verified. In development: the entry leads to
    // a page that explains the concept rather than a 404, and booking is not open. India only
    // (the intl MORE_LINKS branch above deliberately omits it).
    { href: '/gd-arena', label: 'Group Discussions' },
    { href: '/resume', label: 'CV Pointer Lab' },
    { href: '/leaderboard', label: 'Leaderboard' },
    { href: '/skeletons', label: 'Deck Vault' },
    { href: '/cheat-sheet', label: 'Cheat Sheet' },
    { href: '/testimonials', label: 'Testimonials' },
  ];
  const moreActive = MORE_LINKS.some(({ href, active }) => active ?? isActive(href));

  // Render order of the bar: Dashboard, then these three groups, then
  // Insights, then More. `head` is where the trigger label itself goes.
  const NAV_GROUPS = isIntl ? [
    { label: 'Practice', head: '/practice', links: PRACTICE_LINKS.slice(1), isOpen: isActive('/practice'), scroll: false },
  ] : [
    { label: 'Practice', head: '/practice', links: PRACTICE_LINKS.slice(1), isOpen: isActive('/practice'), scroll: false },
    { label: 'GD Briefs', head: '/gd-briefs', links: GD_LINKS, isOpen: isActive('/gd-briefs'), scroll: false },
    {
      label: 'Industry Primers',
      head: `/learn/casebook/${INDUSTRY_PRIMERS[0]?.slug ?? 'industry-primers/asset-management'}`,
      links: PRIMER_LINKS,
      isOpen: isActive('/learn/casebook/industry-primers'),
      scroll: true,
    },
  ];

  return (
    <>
    <header className={`nav-bar sticky top-0 z-40 w-full overflow-hidden max-w-[100vw]${pathname?.startsWith('/cases/') ? ' max-xl:hidden' : ''}`}>
      <div className="container flex h-14 md:h-16 items-center justify-between">

        {/* Left: wordmark + nav links */}
        <div className="flex min-w-0 items-center gap-4 md:gap-6 2xl:gap-8">
          <Link href={user ? '/dashboard' : '/'} className="flex items-center group -ml-4 md:-ml-6 shrink-0 -mt-1.5">
            <Logo variant="light" className="" />
          </Link>

          {sections && <SectionToggle {...menu} />}

          {/* Hamburger retired on mobile: MobileBottomNav's "More" sheet is now
              the single mobile menu, so the phone no longer has two competing
              menus. Hidden (not deleted) to keep this change minimal and
              reversible; the drawer below is consequently dormant on mobile. */}
          {user && (
            <button
              type="button"
              aria-label="Open menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
              className="hidden inline-flex items-center justify-center h-10 w-10 rounded-md text-navy-foreground/70 hover:bg-navy-mid/40 transition-colors"
            >
              <Menu className="h-5 w-5" />
            </button>
          )}

          {/* NAV MUST NOT WRAP. On Free/Lite the right-hand cluster carries an
              extra Upgrade button, which squeezed this row enough that labels
              broke mid-word ("GD / Briefs") and the bar became two lines — Pro
              was fine only because it has no Upgrade button. Fixed by nowrapping
              every label and tightening padding below 2xl, not by removing
              anything: every destination is present at every width. */}
          {user && !sections && (
            <nav className="hidden xl:flex flex-nowrap items-center gap-0.5">
              {PRIMARY_LINKS.map(({ href, label, active }) => {
                const linkActive = active ?? isActive(href);
                return (
                <Link
                  key={href}
                  href={href}
                  className={`relative whitespace-nowrap px-3 py-2 text-sm font-medium transition-colors rounded-sm ${
                    linkActive
                      ? 'text-navy-foreground'
                      : 'text-navy-foreground/50 hover:text-navy-foreground/80'
                  }`}
                >
                  {label}
                  {linkActive && (
                    <span className="absolute bottom-0 left-3 right-3 h-0.5 bg-primary rounded-none" />
                  )}
                </Link>
                );
              })}

              {/* Grouped destinations. The trigger LABEL is also a link, so the
                  dropdown is a shortcut into a section rather than a gate in
                  front of it — clicking "Practice" still lands on /practice. */}
              {NAV_GROUPS.map(({ label, head, links, isOpen, scroll }) => (
                <DropdownMenu key={label}>
                  <DropdownMenuTrigger
                    className={`relative flex items-center gap-1 whitespace-nowrap px-3 py-2 text-sm font-medium transition-colors rounded-sm outline-none ${
                      isOpen ? 'text-navy-foreground' : 'text-navy-foreground/50 hover:text-navy-foreground/80'
                    }`}
                  >
                    {label}
                    <ChevronDown className="h-4 w-4" />
                    {isOpen && <span className="absolute bottom-0 left-3 right-7 h-0.5 bg-primary rounded-none" />}
                  </DropdownMenuTrigger>
                  {/* @ts-ignore - JSX inferred types lack children */}
                  <DropdownMenuContent
                    align="start"
                    className={scroll ? 'w-60 max-h-[70vh] overflow-y-auto' : 'w-52'}
                  >
                    {/* @ts-ignore - JSX inferred types lack children */}
                    <DropdownMenuItem asChild>
                      <Link href={head} className="cursor-pointer w-full font-semibold">
                        {scroll ? 'All industry primers' : `Open ${label}`}
                      </Link>
                    </DropdownMenuItem>
                    {links.map(({ href, label: itemLabel }) => (
                      /* @ts-ignore - JSX inferred types lack children */
                      <DropdownMenuItem key={href} asChild>
                        <Link href={href} className="cursor-pointer w-full">{itemLabel}</Link>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              ))}

              {TRAILING_LINKS.map(({ href, label, active }) => {
                const linkActive = active ?? isActive(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    className={`relative whitespace-nowrap px-3 py-2 text-sm font-medium transition-colors rounded-sm ${
                      linkActive ? 'text-navy-foreground' : 'text-navy-foreground/50 hover:text-navy-foreground/80'
                    }`}
                  >
                    {label}
                    {linkActive && <span className="absolute bottom-0 left-3 right-3 h-0.5 bg-primary rounded-none" />}
                  </Link>
                );
              })}

              {/* Secondary destinations, grouped so the bar never overflows. */}
              <DropdownMenu>
                <DropdownMenuTrigger
                  className={`relative flex items-center gap-1 whitespace-nowrap px-3 py-2 text-sm font-medium transition-colors rounded-sm outline-none ${
                    moreActive
                      ? 'text-navy-foreground'
                      : 'text-navy-foreground/50 hover:text-navy-foreground/80'
                  }`}
                >
                  More
                  <ChevronDown className="h-4 w-4" />
                  {moreActive && (
                    <span className="absolute bottom-0 left-3 right-7 h-0.5 bg-primary rounded-none" />
                  )}
                </DropdownMenuTrigger>
                {/* @ts-ignore - JSX inferred types lack children */}
                <DropdownMenuContent align="start" className="w-52">
                  {MORE_LINKS.map(({ href, label }) => (
                    /* @ts-ignore - JSX inferred types lack children */
                    <DropdownMenuItem key={href} asChild>
                      <Link href={href} className="cursor-pointer w-full">{label}</Link>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </nav>
          )}
        </div>

        {/* Right: points, avatar, theme toggle, sign out.
            shrink-0 so this cluster keeps its size and the nav row absorbs any
            tightening — the reverse squeezed the labels into two lines. Gap
            drops at xl and only opens up at 2xl, where there is room. */}
        <div className="flex shrink-0 items-center gap-3 2xl:gap-4">
          <ThemeToggle />

          {user ? (
            <div className="flex items-center gap-3">
              <div className="hidden sm:flex items-center gap-2 border-r border-navy-mid pr-3">
                <div className="flex items-baseline gap-1">
                  <span className="font-mono text-base font-medium text-primary tabular-nums">{user.points}</span>
                  <span className="text-xs text-navy-foreground/50">pts</span>
                </div>
              </div>
              <Link href="/profile" aria-label="Profile" className="flex-shrink-0 inline-flex items-center justify-center -m-2 p-2 sm:m-0 sm:p-0">
                <span className="relative inline-block">
                <Avatar className={`h-7 w-7 md:h-7 md:w-7 rounded-full shadow-md bg-gradient-to-br from-navy-mid/20 to-navy-mid/40 backdrop-blur-sm cursor-pointer ${tier === 'pro' ? 'ring-2 ring-primary ring-offset-1 ring-offset-background' : tier === 'lite' ? 'ring-2 ring-amber-500 ring-offset-1 ring-offset-background' : 'border border-navy-mid/30'}`}>
                  <AvatarImage src={user.avatar_url || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(user.email || user.id)}`} alt={user.name || ''} />
                  <AvatarFallback className="rounded-full bg-navy-mid text-navy-foreground text-xs font-semibold shadow-inner">
                    {user.name?.charAt(0).toUpperCase() || user.email?.charAt(0).toUpperCase() || '?'}
                  </AvatarFallback>
                </Avatar>
                {tier !== 'free' && (
                  <span className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 ${tier === 'pro' ? 'bg-primary' : 'bg-amber-500'} text-white text-[9px] font-bold px-1.5 py-[1px] rounded-full border border-background shadow-sm uppercase leading-none z-10 whitespace-nowrap`}>
                    {tier}
                  </span>
                )}
                </span>
              </Link>
              {tier !== 'pro' ? (
                <Link
                  href="/upgrade"
                  className="hidden md:inline-flex shrink-0 whitespace-nowrap items-center gap-1 text-xs font-semibold text-primary hover:text-primary-hover transition-colors px-2 py-1.5 border border-primary/20 rounded bg-primary/5"
                >
                  <Sparkles className="h-3 w-3 shrink-0" />
                  Upgrade
                </Link>
              ) : (
                // Pro users still need /upgrade — to extend to a longer plan
                // (quarterly) or ask about institutional/college access.
                <Link
                  href="/upgrade"
                  className="hidden md:inline-flex shrink-0 whitespace-nowrap items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors px-2 py-1.5 border border-border rounded"
                >
                  <Sparkles className="h-3 w-3 shrink-0" />
                  Manage plan
                </Link>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link href={`/login${caseNextQuery}`}>
                <Button variant="ghost" size="sm" className="hidden sm:inline-flex text-navy-foreground/60 hover:text-navy-foreground hover:bg-navy-mid h-8 text-base">
                  Login
                </Button>
              </Link>
              <Link href={`/signup${caseNextQuery}`}>
                <Button size="sm" className="bg-primary text-white hover:bg-primary-hover h-8 text-sm md:text-base rounded-sm font-semibold">
                  Sign up
                </Button>
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Mobile drawer — links are hidden md:flex above; this exposes them on phones */}
      {mounted && menuOpen && user && createPortal(
        <div className="fixed inset-0 z-[60] md:hidden">
          <div
            className="absolute inset-0 bg-navy/50 backdrop-blur-sm"
            onClick={() => setMenuOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 w-[82%] max-w-xs bg-navy border-r border-navy-mid/40 shadow-2xl flex flex-col animate-slide-right">
            <div className="flex items-center justify-between h-14 px-4 border-b border-navy-mid/30">
              <span className="text-navy-foreground font-semibold">Menu</span>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMenuOpen(false)}
                className="inline-flex items-center justify-center h-10 w-10 rounded-md text-navy-foreground/70 hover:bg-navy-mid/40 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto py-2">
              {/* The drawer is the ONLY nav between md and xl, where the
                  desktop bar is hidden. It must therefore carry every group's
                  contents too — listing just PRIMARY + MORE would silently drop
                  Practice, GD Briefs and the primers on tablet widths. */}
              {(isIntl
                ? [...PRIMARY_LINKS, ...PRACTICE_LINKS, ...MORE_LINKS]
                : [
                ...PRIMARY_LINKS,
                ...PRACTICE_LINKS,
                ...GD_LINKS,
                ...TRAILING_LINKS,
                ...MORE_LINKS,
                ...PRIMER_LINKS,
              ]).map(({ href, label, active }) => {
                const linkActive = active ?? isActive(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setMenuOpen(false)}
                    className={`block px-5 py-3 text-[16px] font-medium transition-colors ${
                      linkActive
                        ? 'text-navy-foreground bg-navy-mid/30'
                        : 'text-navy-foreground/60 hover:text-navy-foreground/90'
                    }`}
                  >
                    {label}
                  </Link>
                );
              })}
            </nav>
            <div className="border-t border-navy-mid/30 p-4 flex flex-col gap-3">
              <div className="flex items-center gap-2 text-navy-foreground/60">
                <span className="font-mono text-base font-medium text-primary tabular-nums">{user.points}</span>
                <span className="text-xs">points</span>
              </div>
              {tier !== 'pro' ? (
                <Link
                  href="/upgrade"
                  onClick={() => setMenuOpen(false)}
                  className="inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-primary px-3 py-2 border border-primary/30 rounded bg-primary/5"
                >
                  <Sparkles className="h-4 w-4" /> Upgrade to Pro
                </Link>
              ) : (
                <Link
                  href="/upgrade"
                  onClick={() => setMenuOpen(false)}
                  className="inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-muted-foreground px-3 py-2 border border-border rounded"
                >
                  <Sparkles className="h-4 w-4" /> Manage plan
                </Link>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </header>
    {children && (
      <div className={sections ? 'flex items-start' : undefined}>
        {sections && menu.open && (
          <Suspense fallback={<div className="hidden w-[220px] shrink-0 xl:block" />}>
            <IndiaSections daily={[...PRIMARY_LINKS, ...TRAILING_LINKS]} practice={PRACTICE_LINKS}
              news={GD_LINKS} primers={PRIMER_LINKS} more={MORE_LINKS} />
          </Suspense>
        )}
        {children}
      </div>
    )}
    </>
  );
}
