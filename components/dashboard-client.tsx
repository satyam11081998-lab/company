'use client';

import { VARIANTS, type UserVariant } from '@/components/dashboard/hero';
import FocusHero from '@/components/dashboard/focus-hero';
import { HOME_PHOTOS } from '@/lib/home/photos';
import StudyProgress from '@/components/dashboard/study-progress';
import type { InterviewTrend } from '@/lib/dashboard/interview-trend';
import './dashboard/lines.css';
import { NewsCard } from '@/components/dashboard/news-card';
import { GuesstimateCard } from '@/components/dashboard/guesstimate-card';
import { RecentCard } from '@/components/dashboard/recent-card';
import GettingStartedChecklist from '@/components/dashboard/getting-started-checklist';
import WelcomeTour from '@/components/onboarding/welcome-tour';
// LiveTape removed per owner directive 2026-06-07 — strip not wanted.
// Keep the import path commented for traceability if it's brought back.
// import { LiveTape } from '@/components/dashboard/fomo';
import type { ReadinessResult, ReadinessSubmission } from '@/lib/readiness';
import type { NextAction, FreeQuota } from '@/lib/next-action';
import type { ScoreDimension, GuesstimateDimension } from '@/lib/constants';
import type { DailyContentResponse } from '@/lib/api';
import type { GrowthDelta } from '@/lib/dashboard/growth-deltas';
import type { ActivityItem } from '@/lib/dashboard/recent';
import type { PeerProximityData } from '@/lib/dashboard/peer-proximity';
// LiveTape removed → TapeEvent import no longer needed.
// import type { TapeEvent } from '@/lib/dashboard/activity-feed';
import type { ProofRailData } from '@/lib/dashboard/proof-rail';
import type { SkillGraphData } from '@/lib/dashboard/skill-graph';
import { currentTier, nextTier as careerNextTier, pointsToNextTier } from '@/lib/career-tiers';

export interface DashboardClientProps {
  userName: string;
  points: number;
  readiness: ReadinessResult;
  action: NextAction;
  quota: FreeQuota;
  benchmark?: Partial<Record<ScoreDimension, number>>;
  trajectory: number[];
  /** Score + case type per submission, oldest first — all this component reads. */
  submissions: Pick<ReadinessSubmission, 'score' | 'case_type'>[];
  rankNum: number | null;
  totalUsers: number;
  percentile: number | null;
  avgScore: number | null;
  streak: number;
  initialDaily?: DailyContentResponse | null;
  guesstimateSkills?: Partial<Record<GuesstimateDimension, number>>;
  guesstimateCount?: number;
  heatmap: import('@/lib/dashboard/heatmap').HeatmapData;
  growthDeltas?: GrowthDelta[];
  trend?: InterviewTrend;
  activityFeed: ActivityItem[];
  peerProximity: PeerProximityData;
  cohortActivity?: any[]; // LiveTape removed; prop kept optional so page.tsx doesn't need to change.
  proofRail: ProofRailData;
  skillGraph: SkillGraphData;
  nodeTargets: Map<string, import('@/lib/dashboard/node-to-case').NodeOpenTarget>;
  todayMeta: import('@/lib/dashboard/today-meta').TodayMeta;
  /** Whether today's daily case/guesstimate are already done, + their scores. */
  dailyProgress?: import('@/lib/dashboard/daily-progress').DailyProgress;
  /**
   * International account (0070, US + Europe). Hides the India-only surfaces
   * (GD news brief, casebook links); everything else is shared.
   */
  intl?: boolean;
  /**
   * India dashboard top (2026-09-30): the photos of what today's case, brief
   * and guesstimate are about, and the handwritten line of the day. Picked on
   * the server (lib/dashboard/photos.ts, lib/dashboard/daily-lines.ts) so the
   * photo library and its keyword rules never ship to the browser.
   */
  top?: {
    heroPhoto: import('@/lib/dashboard/photos').DashPhoto;
    briefPhoto: import('@/lib/dashboard/photos').DashPhoto;
    guessPhoto: import('@/lib/dashboard/photos').DashPhoto;
    line: string;
  };
}

export default function DashboardClient(props: DashboardClientProps) {
  const {
    userName, points, readiness, trajectory, submissions,
    rankNum, totalUsers, percentile, streak,
    heatmap, growthDeltas, activityFeed, peerProximity, proofRail,
    skillGraph, nodeTargets, todayMeta
  } = props;
  // cohortActivity intentionally NOT destructured — LiveTape removed.

  // Map real data to UserVariant shape for the prototype components
  const solved = submissions.filter((s) => s.score != null).length;
  const scored = submissions.filter((s) => s.score != null && s.case_type !== 'guesstimate');
  const guesstimateSolved = props.guesstimateCount ?? 0;
  const latest = scored.length ? scored[scored.length - 1].score ?? 0 : 0;
  const best = scored.length ? Math.max(...scored.map((s) => s.score as number)) : 0;
  const readinessVal = readiness.status === 'scored' ? readiness.score : null;

  // Determine user state: new (<5 cases), power (>100), mid (default)
  const userState = solved < 5 ? 'new' : solved > 100 ? 'power' : 'mid';

  // Real career tier derived from points via the SSOT lib (lib/career-tiers).
  // Without this override, `u.tier` would inherit VARIANTS mock strings like
  // 'Senior Analyst' / 'Manager' (consulting-firm names from the prototype)
  // instead of the owner's real ladder (Day 0 Dreamer → Day 1 Hero).
  const tierNow = currentTier(points);
  const tierNext = careerNextTier(points) ?? tierNow;
  const toNextPts = pointsToNextTier(points);

  // Build a UserVariant from real data, falling back to VARIANTS mock for missing fields
  const base = VARIANTS[userState as keyof typeof VARIANTS];
  const u: UserVariant = {
    ...base,
    userState,
    name: userName,
    greeting: props.initialDaily?.date
      ? new Date(props.initialDaily.date).toLocaleDateString('en-IN', {
          timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long',
        })
      : '',
    streak,
    bestStreak: Math.max(streak, base.bestStreak),
    rank: rankNum,
    totalUsers,
    percentile,
    readiness: readinessVal,
    readinessDelta: base.readinessDelta,
    latest,
    best,
    casesSolved: solved,
    totalPoints: points,
    tier: tierNow.name,
    nextTier: tierNext.name,
    toNext: toNextPts,
    trajectory,
    weekCases: base.weekCases,
    sessionMinutes: base.sessionMinutes,
    heatmap,
    activityFeed,
    growthDeltas,
    peerProximity,
    proofRail,
  };

  // Photos + line of the day come from the server; this fallback only covers
  // a caller that passes none (lib/dashboard/guest-sample.ts).
  const top = props.top ?? {
    heroPhoto: HOME_PHOTOS.estimate,
    briefPhoto: HOME_PHOTOS.news,
    guessPhoto: HOME_PHOTOS.whiteboard,
    line: 'Structure first. Numbers second. The story, always.',
  };

  return (
    <div className="dash density-balanced ruled-dashboard">
      {/* FIRST-RUN ORIENTATION — new users only. WelcomeTour is a one-time
          modal (self-gated via localStorage); the checklist persists until the
          first actions are done. Neither renders for established users. */}
      {userState === 'new' && <WelcomeTour />}
      {userState === 'new' && (
        <GettingStartedChecklist
          scoredSolved={scored.length}
          guesstimateSolved={guesstimateSolved}
          intl={props.intl}
        />
      )}

      {/* FOCUS CASE — photo of today's case, practice streak, line of the day.
          One card for every user (it replaced the case / streak / readiness
          hero variants on 2026-09-30). */}
      <FocusHero
        u={u}
        today={todayMeta.casePick}
        todayTitle={props.initialDaily?.case?.title ?? null}
        progress={props.dailyProgress?.case}
        proofRail={proofRail}
        photo={top.heroPhoto}
        line={top.line}
      />

      {/* NEWS + GUESSTIMATE */}
      <div className="ruled-daily">
        {/* GD news briefs are India-only; the guesstimate takes the full row. */}
        {!props.intl && <NewsCard u={u} brief={props.initialDaily?.brief || undefined} photo={top.briefPhoto} />}
        <GuesstimateCard
          u={u}
          daily={props.initialDaily?.guesstimate || undefined}
          progress={props.dailyProgress?.guesstimate}
          photo={top.guessPhoto}
        />
      </div>

      <StudyProgress user={u} trend={props.trend} graph={skillGraph} targets={nodeTargets}
        heatmap={heatmap} feed={activityFeed} hideLearn={props.intl} />
      <div className="ruled-recent"><RecentCard u={u} /></div>
    </div>
  );
}
