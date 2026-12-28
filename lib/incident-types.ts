export const areas = ['practice', 'voice', 'cv', 'interviews', 'account', 'payment', 'briefs', 'decks', 'website'] as const;
export const faults = ['page', 'network', 'service', 'stream', 'action', 'quota'] as const;
export type Area = typeof areas[number];
export type Fault = typeof faults[number];

export function areaFor(path: string): Area {
  const part = path.replace(/^\/(?:us\/)?(?:api\/)?/, '').split('/')[0];
  if (['cases','practice','submit','attempts','results','history','copilot'].includes(part)) return 'practice';
  if (['interview-intelligence','ii','interviews'].includes(part)) return 'interviews';
  if (['realtime','realtime-gemini','speak','transcribe','voice'].includes(part)) return 'voice';
  if (['login','auth','profile','onboarding','signup','reset-password','forgot-password'].includes(part)) return 'account';
  if (['payment','payments','razorpay','upgrade','pricing','checkout'].includes(part)) return 'payment';
  if (['cv','resume','cv-lab','cv-pointer-lab'].includes(part)) return 'cv';
  if (['news','gd-briefs','briefs'].includes(part)) return 'briefs';
  if (['decks','deck-vault'].includes(part)) return 'decks';
  return 'website';
}
