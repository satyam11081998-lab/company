export type ServiceState = 'idle' | 'checking' | 'live' | 'cold' | 'down' | 'degraded';

export function rollup(api: ServiceState, daily: ServiceState, news: ServiceState): ServiceState {
  if (api === 'down') return 'down';
  if ([api,daily,news].includes('checking')) return 'checking';
  if ([api,daily,news].includes('idle')) return 'idle';
  if (daily !== 'live' || news !== 'live') return 'degraded';
  return api;
}

export function dailyState(d: {date?:string; case?:unknown; guesstimate?:unknown; brief?:unknown}, now=Date.now()):ServiceState {
  const ist = new Date(now+19800000).toISOString().slice(0,10);
  return d.date === ist && d.case && d.guesstimate && d.brief ? 'live':'degraded';
}

export function newsState(last:string|null, now=Date.now()):ServiceState {
  const age = now - Date.parse(last || '');
  return age >= 0 && age <= 24*3600000 ? 'live':'degraded';
}
