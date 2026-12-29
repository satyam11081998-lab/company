'use client';

import { NavGroup, SectionLink, StudentRail, useSectionMenu } from '@/components/section-menu';
import { StudentPoints } from '@/components/student-account';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ChevronDown, Home, LogOut, Search, Trophy, TrendingUp, X } from 'lucide-react';
import UsLogo from '@/components/us/brand';
import ThemeButton from '@/components/us/theme-button';
import { GlyphTree } from '@/components/us/art';
import { usButton } from '@/components/us/ui';
import { useUser } from '@/components/user-context';
import { createClient } from '@/lib/supabase/client';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

/**
 * US / Europe app shell (2026-09-26). Rendered by app/(app)/layout.tsx for
 * international accounts ONLY; India keeps AppNav + MobileBottomNav.
 *
 *   desktop  shared student sidebar with US-specific search and destination list
 *   mobile   compact top bar and a 4-tab bottom bar (Home · Practice ·
 *            Progress · Ranks)
 *
 * The case workspace (/cases/…) draws itself full-screen below the 64px bar
 * (components/solve/ConversationalSolve.tsx), so the sidebar and bottom bar
 * are not rendered there at all — nothing hidden stays focusable behind it.
 *
 * Every link goes to a surface a US account can use; India-only tracks
 * (learning, GD, deck vault, CV lab, copilot) are not linked here and are
 * refused server-side for international accounts anyway.
 */

type NavItem = {
  href: string;
  label: string;
  icon: React.ReactNode;
  /** Active when pathname matches and, if given, ?tab= matches. */
  match: { path: string; tab?: string | null; prefix?: boolean };
};

const practice = [
  { href: '/dashboard#today', label: 'Today’s practice', match: { path: '__none__' } },
  { href: '/practice?tab=scored', label: 'Cases', match: { path: '/practice', tab: 'scored' } },
  { href: '/practice?tab=guesstimates', label: 'Market sizing', match: { path: '/practice', tab: 'guesstimates' } },
];
const progress = [
  { href: '/history', label: 'History', match: { path: '/history', prefix: true } },
  { href: '/leaderboard', label: 'Leaderboard', match: { path: '/leaderboard' } },
  { href: '/dashboard#analytics', label: 'Analytics', match: { path: '__none__' } },
];

const TABS: NavItem[] = [
  { href: '/dashboard', label: 'Home', icon: <Home className="h-5 w-5" strokeWidth={1.5} />, match: { path: '/dashboard' } },
  { href: '/practice', label: 'Practice', icon: <GlyphTree className="h-5 w-5" />, match: { path: '/practice', prefix: true } },
  { href: '/history', label: 'Progress', icon: <TrendingUp className="h-5 w-5" strokeWidth={1.5} />, match: { path: '/history', prefix: true } },
  { href: '/leaderboard', label: 'Ranks', icon: <Trophy className="h-5 w-5" strokeWidth={1.5} />, match: { path: '/leaderboard' } },
];

function useIsActive() {
  const pathname = usePathname() || '';
  const params = useSearchParams();
  const tab = params?.get('tab') ?? null;
  return (m: NavItem['match']) => {
    const onPath = m.prefix ? pathname === m.path || pathname.startsWith(m.path + '/') : pathname === m.path;
    if (!onPath) return false;
    if (m.tab === undefined) return true;
    // "Cases" is also the default practice view.
    return m.tab === 'scored' ? tab === 'scored' || tab === null || tab === 'all' : tab === m.tab;
  };
}

export default function UsAppShell({
  children,
  fontClassName = '',
  previewBar = null,
}: {
  children: React.ReactNode;
  fontClassName?: string;
  previewBar?: React.ReactNode;
}) {
  const pathname = usePathname() || '';
  const workspace = pathname.startsWith('/cases/');
  const menu = useSectionMenu('US');
  return (
    <div className={`${fontClassName} us-scope relative z-[1] min-h-screen bg-background`}>
      <a href="#app-main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-[6px] focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:shadow">
        Skip to content
      </a>
      <TopBar workspace={workspace} />
      {previewBar}
      <div className="flex">
        {!workspace && (
          <StudentRail region="US" {...menu}>
            <SearchForm sidebar className="mb-3 mx-1" />
            <Suspense fallback={null}><SidebarLinks /></Suspense>
          </StudentRail>
        )}
        <main id="app-main" className={`min-w-0 flex-1 ${workspace ? '' : 'pb-24 lg:pb-0'}`}>
          {children}
          {!workspace && <AppFooter />}
        </main>
      </div>
      {!workspace && (
        <Suspense fallback={null}>
          <BottomTabs />
        </Suspense>
      )}
    </div>
  );
}

/* ── Top bar ───────────────────────────────────────────────────────────── */

function TopBar({ workspace }: { workspace: boolean }) {
  const { user, tier } = useUser();
  const isGuest = !!user?.is_guest;
  const [searchOpen, setSearchOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setSearchOpen(false), [pathname]);

  return (
    <header className={(workspace ? '' : 'lg:hidden ') + "sticky top-0 z-40 border-b border-border/70 bg-card/90 backdrop-blur-md supports-[backdrop-filter]:bg-card/80"}>
      <div className="flex h-16 items-center gap-0 px-2 min-[400px]:gap-3 sm:px-4 lg:gap-6 lg:px-0">
        <div className="flex shrink-0 items-center lg:w-[248px] lg:px-5 xl:w-auto xl:min-w-[248px] xl:pr-2">
          <Link href="/dashboard" aria-label="MECE, Method for Evaluating Corporate Excellence: dashboard" className="flex items-center rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-4">
            <UsLogo size="sm" tagline={false} className="xl:hidden" />
            <UsLogo size="sm" className="hidden xl:inline-flex" />
          </Link>
        </div>

        <SearchForm className="hidden max-w-md flex-1 md:flex" />
        <div className="flex-1 md:hidden" />

        <div className="flex shrink-0 items-center gap-0 min-[380px]:gap-1 sm:gap-2 lg:pr-6">
          <button
            type="button"
            onClick={() => setSearchOpen((o) => !o)}
            aria-label={searchOpen ? 'Close search' : 'Search cases'}
            aria-expanded={searchOpen}
            className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:hidden"
          >
            {searchOpen ? <X className="h-[18px] w-[18px]" /> : <Search className="h-[18px] w-[18px]" />}
          </button>
          {!isGuest && <StudentPoints onLight />}
          {!isGuest && tier === 'free' && (
            <Link href="/upgrade" className="hidden rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary sm:inline-flex">
              Upgrade
            </Link>
          )}
          <ThemeButton />
          {isGuest ? (
            <>
              <Link href="/login?next=/dashboard" className={usButton('ghost', 'sm', 'hidden sm:inline-flex')}>Log in</Link>
              <Link href="/signup?next=/dashboard" className={usButton('primary', 'sm')}>Sign up free</Link>
            </>
          ) : (
            <AccountMenu />
          )}
        </div>
      </div>
      {searchOpen && (
        <div className="border-t border-border px-3 py-3 md:hidden">
          <SearchForm autoFocus />
        </div>
      )}
    </header>
  );
}

function SearchForm({ className = '', autoFocus = false, sidebar = false }: { className?: string; autoFocus?: boolean; sidebar?: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  return (
    <form
      role="search"
      className={`relative ${className}`}
      onSubmit={(e) => {
        e.preventDefault();
        const term = q.trim();
        router.push(term ? `/practice?q=${encodeURIComponent(term)}` : '/practice');
      }}
    >
      <label htmlFor={sidebar ? 'us-search-sidebar' : autoFocus ? 'us-search-m' : 'us-search'} className="sr-only">
        Search cases and market sizing questions
      </label>
      <Search aria-hidden className={'pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ' + (sidebar ? 'text-white/65' : 'text-muted-foreground')} />
      <input
        id={sidebar ? 'us-search-sidebar' : autoFocus ? 'us-search-m' : 'us-search'}
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        autoFocus={autoFocus}
        placeholder={sidebar ? 'Search practice' : 'Search cases and market sizing questions'}
        className={sidebar
          ? 'h-9 w-full rounded-lg border border-white/15 bg-white/[0.06] pl-9 pr-3 text-sm text-white placeholder:text-white/65 focus-visible:ring-2 focus-visible:ring-white'
          : "h-10 w-full rounded-full border border-border/80 bg-background pl-9 pr-4 text-[14px] text-foreground placeholder:text-muted-foreground focus:border-foreground/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"}
      />
    </form>
  );
}

function AccountMenu() {
  const { user, tier } = useUser();
  const router = useRouter();
  const name = user?.name || user?.email || 'Account';
  const initials = (user?.name || user?.email || '?')
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

  async function signOut() {
    try {
      await fetch('/api/session/end', { method: 'POST', keepalive: true });
    } catch {
      /* sign out regardless */
    }
    await createClient().auth.signOut();
    router.push('/login');
    router.refresh();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account menu"
        className="flex items-center gap-2 rounded-[8px] p-1 pr-1.5 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {user?.avatar_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.avatar_url} alt="" className="h-8 w-8 rounded-full object-cover" />
        ) : (
          <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-full bg-navy text-[12px] font-semibold text-white dark:bg-navy-mid">
            {initials || '?'}
          </span>
        )}
        <span className="hidden text-left leading-tight lg:block">
          <span className="block max-w-[140px] truncate text-[13px] font-semibold text-foreground">{user?.name?.split(' ')[0] || 'Account'}</span>
          <span className="block text-[11px] text-muted-foreground">{tier === 'pro' ? 'Pro plan' : tier === 'lite' ? 'Lite plan' : 'Free plan'}</span>
        </span>
        <ChevronDown aria-hidden className="hidden h-4 w-4 text-muted-foreground lg:block" />
      </DropdownMenuTrigger>
      {/* @ts-ignore - JSX inferred types lack children */}
      <DropdownMenuContent align="end" className="w-60">
        <div className="px-2 py-2">
          <p className="truncate text-[13px] font-semibold text-foreground">{name}</p>
          {user?.email && user.email !== name && <p className="truncate text-[12px] text-muted-foreground">{user.email}</p>}
        </div>
        <DropdownMenuSeparator />
        {/* @ts-ignore - JSX inferred types lack children */}
        <DropdownMenuItem asChild>
          <Link href="/profile" className="w-full cursor-pointer">Profile</Link>
        </DropdownMenuItem>
        {/* @ts-ignore - JSX inferred types lack children */}
        <DropdownMenuItem asChild>
          <Link href="/profile#plan" className="w-full cursor-pointer">Your plan</Link>
        </DropdownMenuItem>
        {/* @ts-ignore - JSX inferred types lack children */}
        <DropdownMenuItem asChild>
          <Link href="/history" className="w-full cursor-pointer">Your sessions</Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {/* @ts-ignore - JSX inferred types lack children */}
        <DropdownMenuItem onSelect={signOut} className="cursor-pointer">
          <LogOut aria-hidden className="mr-2 h-4 w-4" /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* ── Sidebar (desktop) ─────────────────────────────────────────────────── */

function SidebarLinks() {
  const isActive = useIsActive();
  const link = ({ href, label, match }: Omit<NavItem, 'icon'>) => (
    <SectionLink key={href} href={href} label={label} active={isActive(match)} />
  );
  const learn = isActive({ path: '/us/learn', prefix: true });
  return (
    <>
      <SectionLink href="/dashboard" label="Dashboard" primary active={isActive({ path: '/dashboard' })} />
      <NavGroup region="US" title="Practice" active={practice.some(e => isActive(e.match))}>
        {practice.map(link)}
      </NavGroup>
      <NavGroup region="US" title="Your progress" active={progress.some(e => isActive(e.match))}>
        {progress.map(link)}
      </NavGroup>
      <NavGroup region="US" title="Read & learn" active={learn}>
        <SectionLink href="/us/learn" label="Learn" active={learn} />
      </NavGroup>
      <div className="mt-3 border-t border-white/10 pt-2">
        <SectionLink href="mailto:team@mece.in" label="Support" />
      </div>
    </>
  );
}

/* ── Bottom tabs (phones) ──────────────────────────────────────────────── */

function BottomTabs() {
  const isActive = useIsActive();
  return (
    <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
      <ul className="grid grid-cols-4">
        {TABS.map((t) => {
          const active = isActive(t.match);
          return (
            <li key={t.label}>
              <Link
                href={t.href}
                aria-current={active ? 'page' : undefined}
                className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${
                  active ? 'text-primary' : 'text-muted-foreground'
                }`}
              >
                {t.icon}
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/* ── Footer (inside the content column) ────────────────────────────────── */

function AppFooter() {
  return (
    <footer className="border-t border-border/70 bg-card/60 px-4 py-7 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-[1180px] flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <Link href="/dashboard" aria-label="MECE, Method for Evaluating Corporate Excellence: dashboard" className="w-fit rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-4">
          <UsLogo size="sm" taglineOnPhones />
        </Link>
        <div className="flex flex-col gap-2 text-[12.5px] text-muted-foreground sm:items-end">
          <nav aria-label="Legal" className="flex flex-wrap gap-x-6 gap-y-1">
            <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
            <Link href="/terms" className="hover:text-foreground">Terms</Link>
            <Link href="/refund" className="hover:text-foreground">Refunds</Link>
            <a href="mailto:team@mece.in" className="hover:text-foreground">Contact</a>
          </nav>
          <p>&copy; {new Date().getFullYear()} MECE Prep. Not affiliated with any consulting firm.</p>
        </div>
      </div>
    </footer>
  );
}
