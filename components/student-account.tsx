'use client';

import Link from 'next/link';
import { Crown, Trophy } from 'lucide-react';
import { useUser } from '@/components/user-context';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

export function StudentPoints({ compact = false, onLight = false }: { compact?: boolean; onLight?: boolean }) {
  const { user, isIntl } = useUser();
  if (!user || user.is_guest) return null;
  const locale = isIntl ? 'en-US' : 'en-IN';
  const points = user.points ?? 0;
  const exact = points.toLocaleString(locale);
  const total = compact && exact.length > 6
    ? points.toLocaleString(locale, { notation: 'compact', maximumFractionDigits: 1 }) : exact;
  return (
    <Link href="/leaderboard" title={exact + ' points. View leaderboard'}
      aria-label={exact + ' points, view leaderboard'} className={[
        'inline-flex items-center justify-center rounded-lg font-semibold tabular-nums focus-visible:ring-2 focus-visible:ring-current',
        compact ? 'flex-col gap-1 py-1 text-xs' : 'gap-1.5 px-1 py-1.5 text-sm',
        onLight ? 'text-foreground hover:bg-muted' : 'text-white hover:bg-white/10',
      ].join(' ')}>
      <Trophy aria-hidden strokeWidth={1.7} className={'h-4 w-4 ' + (onLight ? 'text-amber-700 dark:text-amber-300' : 'text-amber-200')} />
      {total}
      {!compact && <span className="hidden text-xs font-medium opacity-75 min-[410px]:inline">pts</span>}
    </Link>
  );
}

export function PlanBadge() {
  const { tier } = useUser();
  return (
    <span className={'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold leading-3 ring-1 ring-inset ' +
      (tier === 'pro' ? 'bg-amber-200/10 text-amber-200 ring-amber-200/30' : 'bg-white/10 text-white ring-white/20')}>
      {tier === 'pro' && <Crown aria-hidden className="h-3.5 w-3.5" />}
      {tier === 'pro' ? 'Pro' : tier === 'lite' ? 'Lite' : 'Free'}
    </span>
  );
}

export function StudentAccount({ variant, active }: { variant: 'full' | 'compact' | 'header'; active?: boolean }) {
  const { user, tier } = useUser();
  if (!user) return null;
  const name = user.full_name?.trim() || user.name?.trim() || 'My profile';
  const initials = name.split(/\s+/).slice(0, 2).map(part => part.charAt(0)).join('').toUpperCase();
  return (
    <Link href="/profile" aria-label="Profile" aria-current={active ? 'page' : undefined} title="Profile"
      className={'flex items-center gap-2 rounded-lg hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white ' +
        (variant === 'full' ? 'p-1' : 'shrink-0') + (active ? ' bg-white/10' : '')}>
      <Avatar className="h-8 w-8 shrink-0 rounded-full ring-1 ring-white/20">
        {user.avatar_url && <AvatarImage src={user.avatar_url} alt="" />}
        <AvatarFallback className="bg-navy-mid text-xs font-semibold text-white">{initials}</AvatarFallback>
      </Avatar>
      {variant === 'full' && (
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-white">{name}</span>
          {name !== 'My profile' && <span className="block text-xs text-white/65">View profile</span>}
        </span>
      )}
      {variant === 'full' && <PlanBadge />}
      {variant === 'header' && tier !== 'free' && <span className="hidden sm:flex"><PlanBadge /></span>}
    </Link>
  );
}

export function ProfilePlan() {
  const { user, tier, isIntl } = useUser();
  if (!user || user.is_guest) return null;
  const expiry = user.subscription_expires_at && tier !== 'free' ? new Date(user.subscription_expires_at) : null;
  return (
    <section id="plan" aria-label="Your plan" className="mb-5 flex scroll-mt-20 flex-wrap items-center justify-between gap-4 rounded-xl bg-navy p-5 text-white">
      <div>
        <h2 className="flex items-center gap-3 text-base font-semibold">Your plan <PlanBadge /></h2>
        {expiry && Number.isFinite(expiry.valueOf()) && (
          <p className="mt-1 text-sm text-white/75">
            Active until <time dateTime={expiry.toISOString()} suppressHydrationWarning>
              {expiry.toLocaleDateString(isIntl ? 'en-US' : 'en-IN', { dateStyle: 'medium' })}
            </time>
          </p>
        )}
      </div>
      <Link href="/upgrade" className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-navy hover:bg-white/90 focus-visible:ring-2 focus-visible:ring-primary">
        {tier === 'free' ? 'Compare plans' : 'Manage plan'}
      </Link>
    </section>
  );
}
