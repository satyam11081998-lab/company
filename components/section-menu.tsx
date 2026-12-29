'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  BookOpen, Building2, CalendarCheck, ChartNoAxesColumn, ChevronDown, ChevronLeft, ChevronRight,
  CircleCheck, FilePenLine, Files, GraduationCap, Home, LayoutGrid, LifeBuoy, Lightbulb,
  MessagesSquare, Mic, Newspaper, Presentation, Quote, Radar, ScrollText, Sparkles, Target,
  TrendingUp, Trophy, Users,
} from 'lucide-react';
import { GlyphChain, GlyphDialog, GlyphTree } from '@/components/us/art';
import UsLogo from '@/components/us/brand';
import ThemeToggle from '@/components/theme-toggle';
import { useUser } from '@/components/user-context';
import { StudentAccount, StudentPoints } from '@/components/student-account';

type Region = 'IN' | 'US';

export function useSectionMenu(region: 'IN' | 'US') {
  const key = 'mece.sections.' + region;
  const [open, setOpen] = useState(true);
  useEffect(() => {
    try { setOpen(localStorage.getItem(key) !== 'closed'); } catch { /* storage is optional */ }
  }, [key]);
  return { open, toggle: () => {
    try { localStorage.setItem(key, open ? 'closed' : 'open'); } catch { /* current tab only */ }
    setOpen(!open);
  } };
}

type Entry = { href: string; label: string; active?: boolean };

const icons: Record<string, React.ElementType> = {
  '/dashboard': Home, '/dashboard#today': CalendarCheck, '/practice': LayoutGrid,
  '/practice?tab=scored': GlyphTree, '/practice?tab=guesstimates': GlyphChain,
  '/practice?tab=attempted': CircleCheck, '/history': GlyphDialog, '/leaderboard': Trophy,
  '/interview-intelligence': Mic, '/coach': Sparkles, '/gd-arena': Users, '/resume': FilePenLine,
  '/insights': Lightbulb, '/gd-briefs': Newspaper, '/gd-briefs/radar': Radar,
  '/gd-briefs/abstract': MessagesSquare, '/learn/casebook': BookOpen, '/us/learn': BookOpen,
  '/learn/casebook/case-competitions/why-they-matter': GraduationCap, '/skeletons': Presentation,
  '/cheat-sheet': ScrollText, '/testimonials': Quote, '/dashboard#analytics': ChartNoAxesColumn,
  'mailto:team@mece.in': LifeBuoy,
};
const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white';
const hover = 'text-white/75 hover:bg-white/[0.08] hover:text-white';
const selected = 'bg-white font-semibold text-navy';
const row = 'student-link flex items-center gap-3 rounded-lg px-3 py-2 text-[14px] leading-5 transition-colors ' + focus;

export function SectionLink({ href, label, active, compact, primary }: Entry & { compact?: boolean; primary?: boolean }) {
  const Icon = icons[href] ?? Files;
  const className = [
    compact ? 'mx-auto flex h-10 w-10 items-center justify-center rounded-lg ' + focus : row,
    active ? selected : primary ? 'font-semibold text-white hover:bg-white/10' : hover,
    primary ? 'min-h-10' : '',
  ].join(' ');
  const contents = (
    <>
      <Icon aria-hidden strokeWidth={1.65} className={[
        'shrink-0', active ? 'text-primary' : '', compact ? 'h-[19px] w-[19px]' : primary ? 'h-[18px] w-[18px]' : 'h-4 w-4',
      ].join(' ')} />
      <span className={compact ? 'sr-only' : primary ? 'text-base' : ''}>{label}</span>
    </>
  );
  if (href.startsWith('mailto:')) return <a href={href} className={className}>{contents}</a>;
  return (
    <Link href={href} title={compact ? label : undefined} aria-current={active ? 'page' : undefined} className={className}>
      {contents}
    </Link>
  );
}

const groups = { Practice: Target, 'Your progress': TrendingUp, 'Read & learn': BookOpen } as const;

export function NavGroup({ region, title, active, children }: {
  region: Region; title: keyof typeof groups; active: boolean; children: React.ReactNode;
}) {
  const Icon = groups[title];
  const section = useRef<HTMLElement>(null);
  const reveal = useRef(false);
  const id = 'section-' + title.split(' ')[0].toLowerCase();
  const key = 'mece.sections.' + region + '.' + id;
  const [open, setOpen] = useState(active || region === 'US' || title !== 'Read & learn');
  // Returning to a deep link should reveal its destination, even after a previous collapse.
  const path = usePathname();
  const search = useSearchParams().toString();
  useEffect(() => {
    if (active) { setOpen(true); return; }
    try {
      const pref = localStorage.getItem(key);
      if (pref) setOpen(pref === 'open');
    } catch { /* Navigation still works without storage. */ }
  }, [active, key, path, search]);

  // Reveal the selected link or newly opened list without scrolling the page.
  useEffect(() => {
    const group = section.current;
    const nav = group?.closest('nav');
    if (!open || !group || !nav) return;
    const current = group.querySelector('[aria-current="page"]');
    const target = reveal.current ? group : current;
    reveal.current = false;
    if (!target) return;
    const frame = nav.getBoundingClientRect();
    const bounds = target.getBoundingClientRect();
    const above = bounds.top - frame.top - 8;
    const below = bounds.bottom - frame.bottom + 8;
    if (above < 0) nav.scrollTop += above;
    else if (below > 0) nav.scrollTop += Math.min(above, below);
  }, [open, path, search]);

  return (
    <section ref={section} className="mt-2">
      <h2>
        <button type="button" aria-expanded={open} aria-controls={id}
          className={'flex h-10 w-full items-center gap-3 rounded-lg px-3 text-base font-semibold text-white hover:bg-white/10 ' + focus}
          onClick={() => {
            reveal.current = !open;
            setOpen(!open);
            try { localStorage.setItem(key, open ? 'closed' : 'open'); } catch { /* session only */ }
          }}>
          <Icon aria-hidden strokeWidth={1.8} className="h-[18px] w-[18px]" />
          {title}
          <ChevronDown aria-hidden className={'ml-auto h-4 w-4 text-white/65 motion-safe:transition-transform ' + (open ? '' : '-rotate-90')} />
        </button>
      </h2>
      <div id={id} hidden={!open} className="pl-3">{children}</div>
    </section>
  );
}

export function StudentRail({ open, toggle, region, children }: ReturnType<typeof useSectionMenu> & {
  region: Region; children: React.ReactNode;
}) {
  const { user, tier } = useUser();
  const path = usePathname();
  const Arrow = open ? ChevronLeft : ChevronRight;
  const guest = !user || user.is_guest;
  return (
    <aside aria-label="Sections" className={[
      'sticky top-0 z-30 hidden h-[100dvh] shrink-0 flex-col bg-navy text-navy-foreground',
      region === 'US' ? 'lg:flex' : 'xl:flex', open ? 'w-[252px]' : 'w-[68px]',
    ].join(' ')}>
      <Link href="/dashboard" aria-label="MECE, Method for Evaluating Corporate Excellence, dashboard"
        className={'flex shrink-0 flex-col border-b border-white/10 ' + focus + (open ? ' items-start px-6 py-5' : ' items-center py-6')}>
        <UsLogo inverse tagline={false} className={open ? '' : '[&>span]:hidden'} />
        {open && <span className="mt-2 text-xs font-medium leading-4 text-white/70">
          Method for Evaluating<br />Corporate Excellence
        </span>}
      </Link>
      <button type="button" className="absolute right-0 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 translate-x-1/2 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-md transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary"
        onClick={toggle} aria-controls="student-sections" aria-expanded={open} aria-label={open ? 'Hide menu' : 'Show menu'}>
        <Arrow aria-hidden className="h-[18px] w-[18px]" />
      </button>
      <nav id="student-sections" aria-label="Student navigation"
        className={'student-links min-h-0 flex-1 overflow-y-auto overscroll-contain py-3 ' + (open ? 'ml-3 mr-4' : 'mx-2')}>
        {open ? children : <Suspense fallback={null}><Shortcuts region={region} /></Suspense>}
      </nav>
      <div className={'flex shrink-0 flex-col gap-2 border-t border-white/10 py-3 ' + (open ? 'px-4' : 'items-center')}>
        <div className={'flex items-center ' + (open ? 'justify-between' : 'flex-col gap-2')}>
          {!guest && <StudentPoints compact={!open} />}
          <ThemeToggle />
        </div>
        {guest ? (
          <>
            <Link href="/signup?next=/dashboard" className={row + ' text-white hover:bg-white/10'}>
              {open ? 'Create a free account' : 'Join'}
            </Link>
            <Link href="/login?next=/dashboard" className={'rounded-lg py-1 text-center text-sm text-white hover:bg-white/10 ' + focus}>Log in</Link>
          </>
        ) : (
          <>
            <StudentAccount variant={open ? 'full' : 'compact'} active={path === '/profile'} />
            {open && tier !== 'pro' && (
              <Link href="/upgrade" className={'flex items-center justify-center gap-2 rounded-lg bg-white/10 py-2 text-sm font-medium text-white hover:bg-white/15 ' + focus}>
                <Sparkles aria-hidden className="h-4 w-4" /> Upgrade{tier === 'lite' ? ' to Pro' : ''}
              </Link>
            )}
          </>
        )}
      </div>
    </aside>
  );
}

function Shortcuts({ region }: { region: Region }) {
  const path = usePathname();
  const tab = useSearchParams().get('tab');
  const sizing = tab === 'guesstimates';
  const links: Entry[] = [
    { href: '/dashboard', label: 'Dashboard' },
    { href: '/practice', label: 'Practice', active: path === '/practice' && !sizing && tab !== 'scored' },
    { href: '/practice?tab=scored', label: 'Cases', active: path === '/practice' && tab === 'scored' },
    { href: '/practice?tab=guesstimates', label: region === 'US' ? 'Market sizing' : 'Guesstimates', active: path === '/practice' && sizing },
    { href: '/history', label: 'My conversations' },
    { href: '/leaderboard', label: 'Leaderboard' },
    { href: region === 'US' ? '/us/learn' : '/learn/casebook', label: 'Learn' },
  ];
  return <div className="space-y-1">{links.map(e =>
    <SectionLink key={e.href} {...e} compact active={e.active ?? (path === e.href || path.startsWith(e.href + '/'))} />
  )}</div>;
}

type Props = { practice: Entry[]; news: Entry[]; primers: Entry[]; more: Entry[]; daily: Entry[] };
export function IndiaSections({ practice, news, primers, more, daily }: Props) {
  const path = usePathname();
  const params = useSearchParams();
  const tab = params.get('tab');
  const isCurrent = (e: Entry) => {
    if (typeof e.active === 'boolean') return e.active;
    if (e.href.startsWith('/practice')) return path === '/practice' &&
      (tab ? e.href === '/practice?tab=' + tab : e.href === '/practice');
    if (e.href === '/gd-briefs' && news.slice(1).some(item => path.startsWith(item.href))) return false;
    return path === e.href || path.startsWith(e.href + '/');
  };
  const link = (e: Entry) => <SectionLink key={e.href} {...e} active={isCurrent(e)} />;
  const training = ['/interview-intelligence', '/coach', '/gd-arena', '/resume'];
  const drills = [...practice.slice(0, 3), ...more.filter(e => training.includes(e.href))];
  const progress = [...practice.slice(3), ...more.filter(e => e.href === '/leaderboard')];
  const reading = more.filter(e => !training.includes(e.href) && e.href !== '/leaderboard');
  return (
    <>
      {daily.slice(0, 1).map(e => <SectionLink key={e.href} {...e} primary active={isCurrent(e)} />)}
      <NavGroup region="IN" title="Practice" active={drills.some(isCurrent)}>
        {drills.map(link)}
      </NavGroup>
      <NavGroup region="IN" title="Your progress" active={progress.some(isCurrent)}>
        {progress.map(link)}
      </NavGroup>
      <NavGroup region="IN" title="Read & learn" active={[...daily.slice(1), ...news, ...primers, ...reading].some(isCurrent)}>
        {daily.slice(1).map(link)}
        {news.map(link)}
        <details className="group" open={path.startsWith('/learn/casebook/industry-primers/')}>
          <summary className={row + ' cursor-pointer list-none ' + hover}>
            <Building2 className="h-4 w-4 shrink-0" aria-hidden strokeWidth={1.65} />
            Industry Primers <ChevronDown className="ml-auto h-4 w-4 group-open:rotate-180" aria-hidden />
          </summary>
          <div className="pl-3">{primers.map(link)}</div>
        </details>
        {reading.map(link)}
      </NavGroup>
    </>
  );
}
