// One practical next step per message. Examples never use customer data.
import type { NudgeKind, NudgeTarget } from './recipients';
import type { ContentMarket } from '@/lib/market';

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.mece.in').replace(/\/+$/, '');

function esc(s: unknown): string {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function firstName(name: string | null, email: string): string {
  const n = (name || '').trim().split(/\s+/)[0];
  if (n && n.length >= 2 && /^[\p{L}'’-]+$/u.test(n)) return n;
  const local = email.split('@')[0].split(/[._-]/)[0];
  return local && /^[a-z]{2,}$/i.test(local) ? local.charAt(0).toUpperCase() + local.slice(1) : 'there';
}

export interface NudgeMail {
  subject: string;
  /** Minimal HTML: paragraphs and one link. */
  html: string;
  /** The real text/plain part, written by hand rather than stripped from HTML. */
  text: string;
  /** For the dedupe key and the cooldown. */
  sourceId: string;
}

/**
 * The copy. One function per bucket so each reads like something a person would
 * send, instead of one template with the nouns swapped.
 */
function copyFor(t: NudgeTarget, market: ContentMarket): { subject: string; paras: string[]; link: { label: string; url: string } } {
  const name = firstName(t.user.name, t.user.email);
  const sizing = market === 'US' ? 'market sizing question' : 'guesstimate';
  const caseRef=t.caseTitle?'\u201c'+t.caseTitle.replace(/\s+/g,' ').trim().slice(0,100)+'\u201d':'your case';
  const hi='Hi '+name+',';
  const practice=SITE+'/practice';
  const caseUrl=t.caseId?SITE+'/cases/'+encodeURIComponent(t.caseId):practice;
  const proof=t.peers && t.peers>=10 ? [t.peers+' other learners submitted an answer to this case in the past 30 days.'] : [];
  switch(t.kind){
    case 'abandoned':
      return {subject:'One question to pick up your case',
        paras:[hi,'Last time, you were working on '+caseRef+'. Here is one way back in.',
          'Which assumption would change your recommendation most? Start there, then explain how you would check it.',
          ...proof,'If something got in the way, reply to this email and tell us where you got stuck.'],
        link:{label:'Reopen the case',url:caseUrl}};
    case 'finished':
      return {subject:'Would you give the same answer again?',
        paras:[hi,'You submitted '+caseRef+'. Before you open the review, try explaining your conclusion in two sentences.',
          'Give the decision first. Then name the one fact that makes it convincing. Compare that with what you wrote.'],
        link:{label:'Find my review in History',url:SITE+'/history'}};
    case 'returning':
      return {subject:'Try one decision without looking at your notes',
        paras:[hi,'Think back to '+caseRef+'. What would make you change your conclusion?',
          'Pick one assumption, change it and follow the effect through your reasoning. A saved map lets you do this on a private copy.'],
        link:{label:'Revisit my approach',url:SITE+'/history'}};
    case 'plan_start':
      return {subject:'A simple way to use your first week',
        paras:[hi,'Choose one topic you expect in an interview. Try it in Learning mode and write down the point where you needed a hint.',
          'Come back to a different question on that topic and see if you can handle that step on your own.'],
        link:{label:'Choose a case',url:practice}};
    case 'renewal':
      return {subject:'Make time for one last practice review',
        paras:[hi,'Your current access period ends within five days. Take a look at a recent answer while the approach is still familiar.',
          'Choose one improvement you could repeat in your next interview. You can also check your current access on your profile.'],
        link:{label:'Review my practice',url:SITE+'/history'}};
    case 'habit':
      return {subject:'Can you use the same idea in another industry?',
        paras:[hi,'You came back to practice in the past week. Try the same approach in a different industry to see what stuck.',
          'Which assumption needs to change first? Explain why before you run the numbers.'],
        link:{label:'Try a different topic',url:practice}};
    default:
      return {subject:'Your first case starts with a question',
        paras:[hi,'Try a '+sizing+'. Before you calculate anything, decide what you are counting, where and over what period.',
          'For example, the number of rides in a day and the number of vehicles needed are two different questions. What would connect them?'],
        link:{label:'Choose my first question',url:practice+'?tab=guesstimates'}};
  }
}

export const NUDGE_LABEL:Record<NudgeKind,string>={
  abandoned:'Unfinished case, 1 to 7 days',finished:'First review, 1 to 7 days',never_started:'No start, 24 to 48 hours',
  returning:'Away for 14 to 30 days',habit:'Practised on more than one day',plan_start:'First week of plan access',renewal:'Access ending within five days',
};
export function sampleNudge(kind:NudgeKind,market:ContentMarket):NudgeTarget{
  return {kind,user:{id:'example',email:'sample@example.invalid',name:'Alex',market,createdAt:null,tier:'free'},
    caseTitle:market==='IN'?'A delivery service in Pune':'A delivery service in Chicago',caseId:null,score:null,daysAgo:2};
}

/**
 * Render one nudge. `unsubscribeUrl` is required: these are marketing mail under
 * every definition that matters, so they carry a real unsubscribe link and the
 * one-click header, even though they read like a personal note.
 */
export function renderNudge(t: NudgeTarget, market: ContentMarket, unsubscribeUrl: string): NudgeMail {
  const { subject, paras, link } = copyFor(t, market);

  const html = [
    '<!doctype html><html><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    `<title>${esc(subject)}</title></head>`,
    '<body style="margin:0;padding:0;background:#ffffff;">',
    '<div style="max-width:560px;margin:0 auto;padding:24px 16px;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#1A2233;">',
    ...paras.map((p) => `<p style="margin:0 0 14px;">${esc(p)}</p>`),
    `<p style="margin:0 0 20px;"><a href="${esc(link.url)}" style="color:#C8102E;font-weight:600;">${esc(link.label)}</a></p>`,
    '<p style="margin:0 0 4px;">Team MECE</p>',
    '<p style="margin:0;font-size:12px;color:#575E68;">MECE · mece.in · ',
    `<a href="${esc(unsubscribeUrl)}" style="color:#575E68;">unsubscribe</a></p>`,
    '</div></body></html>',
  ].join('');

  const text = [
    ...paras,
    `${link.label}: ${link.url}`,
    '',
    'Team MECE',
    'MECE · mece.in',
    `Unsubscribe: ${unsubscribeUrl}`,
  ].join('\n\n');

  return { subject, html, text, sourceId: `lifecycle:${t.kind}` };
}
