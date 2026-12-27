export function starterHint(title: string, kind: string, supplied?: string | null): string {
  if (kind !== 'guesstimate') return supplied?.trim() || 'Which decision is the client trying to make? What would change your advice?';
  if (isCapacityQuestion(title)) return 'What needs to be served in a day? How much can one unit serve over that same period?';
  return 'What exactly are you counting? Choose a unit and a time period before splitting it into parts.';
}

export function isCapacityQuestion(title: string) {
  return /\b(rickshaws?|autos?|vehicles?|taxis?|buses|lanes?|counters?|pumps?|atm[s]?|flights?|cars?|cabs?|trains?|staff|cashiers?)\b/i.test(title)
    && !/\b(revenues?|sales|sold|prices?|pricing|fares?|market size|value|turnover|costs?|spend)\b/i.test(title);
}

// Role suggestions are transparent topic matches, not company or placement claims.
export const roles = ['Consulting', 'Sales and marketing', 'Operations', 'Analytics', 'Finance'] as const;
const roleTopics: Record<typeof roles[number], RegExp> = {
  Consulting: /profit|market entry|growth|strategy|merger|acquisition|pricing|market sizing|guesstimate/,
  'Sales and marketing': /growth|pricing|marketing|sales|distribution|brand|retail|campaign|launch|customer|channel/,
  Operations: /supply|logistics|operations|fleet|factory|warehouse|transport|capacity|cost|delivery|inventory|rickshaw|lanes/,
  Analytics: /guesstimate|sizing|analytics|data|retention|conversion|churn|metrics|traffic/,
  Finance: /financ|valuation|bank|profit|invest|merger|acquisition|margin|capital|revenue/,
};
export function roleMatch(role: string, task: { title: string; type: string }) {
  return !roles.some(r => r === role) || roleTopics[role as typeof roles[number]]
    .test((task.type + ' ' + task.title).toLowerCase().replace(/[_-]/g, ' '));
}
