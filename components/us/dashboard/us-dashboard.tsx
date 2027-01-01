import Link from 'next/link';
import { UserRound } from 'lucide-react';
import { dayKey, greetingFor, longDate } from '@/components/us/dashboard/format';
import {
  ContinueSessions,
  Greeting,
  NextBestAction,
  PlanStatus,
  ProgressChart,
  RecentActivity,
  SkylineBanner,
  StatCards,
  Streak,
  TodayPractice,
  TodaySizing,
  TypePerformance,
} from '@/components/us/dashboard/modules';
import StudyProgress from '@/components/dashboard/study-progress';
import type { usProgress } from '@/lib/us-market/practice-progress';
import '@/components/dashboard/lines.css';
import './us-lines.css';
import { IconChip, usButton } from '@/components/us/ui';
import type { UsDashboardModel, UsTodayItem } from '@/lib/us-market/dashboard';

export interface UsDashboardProps {
  firstName: string | null;
  tz: string;
  model: UsDashboardModel;
  points: number;
  progress: ReturnType<typeof usProgress>;
  limitedHistory?: boolean;
  followUp?: React.ReactNode;
  todayCase: UsTodayItem | null;
  todaySizing: UsTodayItem | null;
  tier: 'free' | 'lite' | 'pro';
  expiresAt: string | null;
  isGuest: boolean;
  streak: number;
  /** YYYY-MM-DD override for the daily rotation (previews and tests); defaults to today in `tz`. */
  day?: string;
}

export default function UsDashboard(p: UsDashboardProps) {
  const focusType = p.model.nextAction?.focusType ?? null;
  const today = p.day ?? dayKey(new Date(), p.tz);
  const todayHref = p.todayCase && !p.todayCase.done ? `/cases/${p.todayCase.id}` : null;

  return (
    <div className="us-dashboard container max-w-7xl pb-10 pt-3">
      <div className="dash density-balanced ruled-dashboard us-lines">
        <div className="us-welcome relative isolate overflow-hidden">
          <SkylineBanner dayKey={today} />
          <Greeting greeting={greetingFor(p.tz)} firstName={p.firstName} />
        </div>
        {p.followUp}
        {p.isGuest && (
          <div className="border-t border-border flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3.5">
              <IconChip tone="sky" size="sm"><UserRound /></IconChip>
              <p className="text-[14px] text-foreground">
                <span className="font-semibold">You&apos;re practicing without an account.</span>{' '}
                <span className="text-muted-foreground">Create one to keep your score, history and streak.</span>
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Link href="/login?next=/dashboard" className={usButton('ghost', 'sm')}>Log in</Link>
              <Link href="/signup?next=/dashboard" className={usButton('primary', 'sm')}>Sign up free</Link>
            </div>
          </div>
        )}

        <div className="us-focus relative isolate overflow-hidden">
          <TodayPractice item={p.todayCase} className="us-awaiting" daily={{ dateLabel: longDate(p.tz), dayKey: today }} />
          <Streak count={p.streak} timestamps={p.model.recentTimestamps} tz={p.tz} className="streak-on-photo" />
        </div>
        <div className="ruled-daily">
          <NextBestAction model={p.model} todayHref={todayHref} />
          <TodaySizing item={p.todaySizing} />
        </div>
        {p.model.inProgress.length > 0 && <ContinueSessions items={p.model.inProgress} tz={p.tz} className="us-resume" />}

        <div id="analytics" className="scroll-mt-28">
          {p.limitedHistory && <p className="py-3 text-sm text-muted-foreground">Progress is based on your latest 400 submissions.</p>}
          <StudyProgress
            user={{ readiness: p.progress.interviewAverage, totalPoints: p.points, streak: p.streak }}
            trend={p.progress.trend}
            heatmap={p.progress.heatmap}
            {...p.progress.compass}
            timeZone={p.tz}
          />
        </div>
        <StatCards model={p.model} className="us-figures" />
        <div className="us-pair">
          <ProgressChart model={p.model} />
          <TypePerformance stats={[...p.model.byType, p.model.sizing]} focusType={focusType} />
        </div>
        <RecentActivity items={p.model.activity} tz={p.tz} className="us-recent" />
        <PlanStatus tier={p.tier} expiresAt={p.expiresAt} isGuest={p.isGuest} tz={p.tz} className="us-plan" />
      </div>
    </div>
  );
}
