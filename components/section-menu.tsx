'use client';

import { useEffect, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ChevronDown, PanelLeftClose, PanelLeftOpen } from 'lucide-react';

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

export function SectionToggle({ open, toggle, intl = false }: {
  open: boolean; toggle: () => void; intl?: boolean;
}) {
  const Icon = open ? PanelLeftClose : PanelLeftOpen;
  const label = open ? 'Hide menu' : 'Show menu';
  return (
    <button type="button" aria-label={label} title={label} aria-expanded={open}
      onClick={toggle} className={'hidden h-10 shrink-0 items-center justify-center gap-2 rounded-md text-sm font-medium focus-visible:ring-2 focus-visible:ring-current ' +
        (intl ? 'lg:flex w-10 text-muted-foreground hover:bg-muted' :
          'xl:flex px-3 text-navy-foreground/80 hover:bg-navy-mid/40 hover:text-navy-foreground')}>
      <Icon aria-hidden className="h-[18px] w-[18px]" />
      {!intl && label}
    </button>
  );
}

type Entry = { href: string; label: string; active?: boolean };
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
  const link = (e: Entry) => {
    const active = isCurrent(e);
    return <Link key={e.href} href={e.href} aria-current={active ? 'page' : undefined}
      className={'block rounded-md px-3 py-2 text-[14px] leading-5 focus-visible:ring-2 focus-visible:ring-primary ' +
        (active ? 'bg-primary/[0.08] font-semibold text-primary' : 'text-foreground/80 hover:bg-muted hover:text-foreground')}>
      {e.label}
    </Link>;
  };
  const heading = 'mb-1 mt-5 px-3 text-[11px] font-semibold uppercase tracking-[0.13em] text-muted-foreground';
  const training = ['/interview-intelligence', '/coach', '/gd-arena', '/resume'];
  const progress = ['/leaderboard'];
  return (
    <aside aria-label="Sections" className="sticky top-16 hidden h-[calc(100dvh-4rem)] w-[220px] shrink-0 overflow-y-auto overscroll-contain border-r border-border/70 bg-card px-3 pb-8 pt-4 xl:block">
      <nav aria-label="Student navigation">
        {daily.slice(0, 1).map(link)}
        <h2 className={heading}>Practice</h2>
        {practice.slice(0, 3).map(link)}
        {more.filter(e => training.includes(e.href)).map(link)}
        <h2 className={heading}>Your progress</h2>
        {practice.slice(3).map(link)}
        {more.filter(e => progress.includes(e.href)).map(link)}
        <h2 className={heading}>Read &amp; learn</h2>
        {daily.slice(1).map(link)}
        {news.map(link)}
        <details className="group" open={path.startsWith('/learn/casebook/industry-primers/')}>
          <summary className="flex cursor-pointer list-none items-center justify-between rounded-md px-3 py-2 text-sm text-foreground/80 hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary">
            Industry Primers <ChevronDown className="h-4 w-4 group-open:rotate-180" aria-hidden />
          </summary>
          <div className="pl-3">{primers.map(link)}</div>
        </details>
        {more.filter(e => !training.includes(e.href) && !progress.includes(e.href)).map(link)}
      </nav>
    </aside>
  );
}
