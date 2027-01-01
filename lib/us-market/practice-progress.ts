import { interviewTrend } from '../dashboard/interview-trend';
import { usTypeLabel } from './labels';
import { US_BRANCHES } from './skill-questions';
import type { UsDashboardModel, UsSubmissionRow } from './dashboard';
import type { CompassProps } from '@/components/dashboard/skill-compass';

const DAY = 86400000;

// Convert instants to local calendar dates before arithmetic. A day stays a
// single heatmap cell even if clocks change during that day.
export function localCalendar(tz: string) {
  const formatter = new Intl.DateTimeFormat('en-US', {timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'});
  return (value: string | Date) => {
    const parts = formatter.formatToParts(new Date(value));
    const part = (key: string) => parts.find(p=>p.type===key)!.value;
    return part('year')+'-'+part('month')+'-'+part('day');
  };
}

export function usProgress(rows: UsSubmissionRow[], model: UsDashboardModel, tz: string, now: Date) {
  const dateKey = localCalendar(tz);
  const through = dateKey(now);
  const end = Date.parse(through);
  const weeks = Array.from({length:52}, () => Array<number>(7).fill(0));
  const scored = new Map<string, Set<string>>();
  const seen = new Set<string>();
  const chronological = [...rows].reverse();
  const typeOf = (r: UsSubmissionRow) => r.rubric === 'guesstimate' ? 'guesstimate' : r.type;
  const interviews = chronological.map(r => {
    const daysAgo = (end - Date.parse(dateKey(r.created_at))) / DAY;
    if (daysAgo >= 0 && daysAgo < 364) {
      const i = 363 - daysAgo;
      weeks[Math.floor(i / 7)][i % 7]++;
    }
    const type = typeOf(r);
    const key = r.case_id ?? r.id;
    const first = r.firstAttempt ?? !seen.has(key);
    if (r.score != null) {
      seen.add(key);
      if (type) {
        if (!scored.has(type)) scored.set(type,new Set());
        scored.get(type)!.add(key);
      }
    }
    return {score:r.score,case_type:type,is_first_attempt:first,created_at:r.created_at,
      feedback_json:{breakdown:r.breakdown}};
  });
  const trend = interviewTrend(interviews, chronological.map(r=>r.title), now, dateKey);
  // The trajectory's summary uses the same first interviews as the chart.
  // The US "Your numbers" section retains its all-session average.
  const firstScores = interviews.flatMap(r => r.is_first_attempt && r.case_type !== 'guesstimate' &&
    r.score != null && Number.isFinite(r.score) ? [r.score] : []);
  const interviewAverage = firstScores.length
    ? Math.round(firstScores.reduce((sum, score) => sum + score, 0) / firstScores.length)
    : null;
  const stats = [...model.byType, model.sizing];
  const focus = model.nextAction?.focusType;
  const nodes: CompassProps['graph']['nodes'] = stats.map(s => {
    // As on the existing US map, mastery requires an 80+ average and two
    // distinct cases. Unscored Learning sessions cannot earn mastery.
    const attempts = scored.get(s.type)?.size ?? 0;
    const mastered = attempts >= 2 && s.avg != null && s.avg >= 80;
    return { id:s.type, cluster:s.type, lbl:s.label, attempts, best:null,
      s:s.type===focus ? 'next' : mastered ? 'done' : s.count ? 'active' : 'locked',
      average:s.avg, practiced:s.count, lastAt:s.lastAt };
  });
  const targets: CompassProps['targets'] = new Map();
  for (const s of stats) {
    targets.set(s.type,{kind:'case',resumeHint:'Practice '+(s.type==='m&a'?'M&A':s.label.toLowerCase()),
      href:s.type==='guesstimate'?'/practice?tab=guesstimates':'/practice?tab=scored&focus='+encodeURIComponent(s.type)});
  }
  const feed = rows.slice(0,20).map(r=>({id:r.id,title:r.title||usTypeLabel(typeOf(r)),cluster:typeOf(r)}));
  const compass: CompassProps = {
    graph:{nodes,edges:[]}, targets, feed, hideLearn:true,
    branches:US_BRANCHES, preferred:focus ?? nodes.find(n=>n.s==='active')?.id,
  };
  return {trend,interviewAverage,heatmap:{through,weeks},compass};
}
