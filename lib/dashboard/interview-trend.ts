import { SCORE_DIMENSIONS, SCORE_DIMENSION_LABELS, SCORE_DIMENSION_MAX } from '../constants';

type Row = {
  score: number | null;
  case_type?: string | null;
  is_first_attempt?: boolean | null;
  created_at: string;
  feedback_json?: { breakdown?: unknown } | null;
};
export type InterviewTrend = ReturnType<typeof interviewTrend>;

// The dashboard reader already masks unranked submissions. Keep breakdowns
// on the server and send the client only chart points and aggregate means.
export function interviewTrend(rows: Row[], titles: (string | null | undefined)[], now: Date,
  localDay?: (date: Date | string) => string) {
  const eligible = rows.flatMap((row, index) => {
    if (row.score == null || !Number.isFinite(row.score) || row.is_first_attempt === false ||
        row.case_type === 'guesstimate') return [];
    return [{ score: row.score, title: titles[index] || 'Case interview',
      date: row.created_at, breakdown: row.feedback_json?.breakdown }];
  });
  const last = eligible.slice(-10);
  const midnight = new Date(now.getTime() + 19800000);
  midnight.setUTCHours(0, 0, 0, 0);
  const monday = midnight.getTime() - ((midnight.getUTCDay() + 6) % 7) * 86400000 - 19800000;
  // US viewers use their local calendar, including the week of a DST change.
  const weekStart = localDay ? Date.parse(localDay(now)) : 0;
  const localMonday = weekStart - ((new Date(weekStart).getUTCDay()+6)%7)*86400000;
  const dimensions = SCORE_DIMENSIONS.map(key => {
    const average = (set: typeof last) => {
      const values = set.flatMap(r => {
        const value = (r.breakdown as Record<string, unknown> | undefined)?.[key];
        return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= SCORE_DIMENSION_MAX[key] ? [value] : [];
      });
      return values.length ? Math.round(100 * values.reduce((a, b) => a + b, 0) /
        (values.length * SCORE_DIMENSION_MAX[key])) : null;
    };
    return { label: key === 'synthesis' ? 'Synthesis' : SCORE_DIMENSION_LABELS[key],
      value: average(last.slice(-5)), previous: last.length === 10 ? average(last.slice(0, 5)) : null };
  });
  return {
    points: last.map(({ score, title, date }) => ({ score, title, date })),
    best: eligible.reduce<number | null>((best, { score }) => Math.max(best ?? 0, score), null),
    week: eligible.filter(r => Date.parse(r.date) <= now.getTime() &&
      (localDay ? Date.parse(localDay(r.date)) >= localMonday : Date.parse(r.date) >= monday)).length,
    dimensions,
  };
}
