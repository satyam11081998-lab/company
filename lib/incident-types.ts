export const areas = ['practice', 'voice', 'cv', 'interviews', 'account', 'payment', 'briefs', 'decks', 'website'] as const;
export const faults = ['page', 'network', 'service', 'stream', 'action', 'quota'] as const;
export type Area = typeof areas[number];
export type Fault = typeof faults[number];

function section(path: string) {
  return path.split(/[?#]/,1)[0].replace(/^\/(?:us(?:\/|$))?(?:api\/)?/, '').split('/')[0] || 'home';
}

export function areaFor(path: string): Area {
  const part = section(path);
  if (['cases','practice','submit','attempts','results','history','copilot','prep-copilot','skeletons','gd-arena','arena'].includes(part)) return 'practice';
  if (['interview-intelligence','ii','interviews'].includes(part)) return 'interviews';
  if (['realtime','realtime-gemini','speak','transcribe','voice'].includes(part)) return 'voice';
  if (['login','auth','profile','onboarding','signup','reset-password','forgot-password','session-conflict','verify','join'].includes(part)) return 'account';
  if (['payment','payments','razorpay','upgrade','pricing','checkout'].includes(part)) return 'payment';
  if (['cv','resume','cv-lab','cv-pointer-lab'].includes(part)) return 'cv';
  if (['news','gd-briefs','briefs','radar','abstract'].includes(part)) return 'briefs';
  if (['decks','deck-vault'].includes(part)) return 'decks';
  return 'website';
}

// Fixed vocabulary only. No page paths, queries, exception messages, draft text or identifiers.
export const screens = ['dashboard','practice','cases','results','history','profile','upgrade','pricing',
  'login','signup','onboarding','cv','cv-lab','interview-intelligence','decks','briefs','admin','home','other',
  'insights','learn','skeletons','glossary','leaderboard','gd-arena','arena','prep-copilot','radar','abstract',
  'casebook','cheat-sheet','testimonials','offers','join','session-conflict','verify','auth','feedback',
  'forgot-password','reset-password','methodology','privacy','terms','refund','survey','about','search',
  'case-interview-examples','market-sizing-questions','mece-framework','certificates','shared','usd-demo',
  'coach','crm'] as const;
export const signals = ['TypeError','ReferenceError','RangeError','SyntaxError','unhandled rejection',
  'page error','website API','backend','database','interview service','server action',
  'Error','opaque script','resize loop','storage blocked','storage full','SecurityError','DOMException',
  'chunk load','hydration','DOM mismatch','undefined property','failed fetch','render error'] as const;
export const sources = ['bundle','first party','external','extension','unknown'] as const;
export const platforms = ['Android','iOS','Windows','macOS','Linux','other'] as const;
export const browsers = ['Edge','Chrome','Firefox','Safari','WebView','other'] as const;
export const traps = ['window','promise','boundary','global boundary'] as const;
export type BrowserContext = {
  screen: typeof screens[number]; signal: typeof signals[number]; status?: number;
  source?: typeof sources[number]; platform?: typeof platforms[number]; browser?: typeof browsers[number];
  trap?: typeof traps[number]; bundle?: string;
};
export const validBundle = (v: unknown) => typeof v === 'string' && /^[a-f0-9]{16}:[1-9]\d{0,6}:[1-9]\d{0,6}$/.test(v);
export function screenFor(path: string): BrowserContext['screen'] {
  const segment = section(path);
  if (['p','s','f','r'].includes(segment)) return 'shared';
  if (segment === 'learn-static') return 'learn';
  if (segment === 'deck-vault') return 'decks';
  if (segment === 'gd-briefs') return 'briefs';
  if (segment === 'resume' || segment === 'cv-pointer-lab') return 'cv';
  return screens.find(v => v === segment) || 'other';
}

function classify(name: string, message: string, trap: BrowserContext['trap']): BrowserContext['signal'] {
  if (/^ResizeObserver loop (limit exceeded|completed with undelivered notifications)/i.test(message)) return 'resize loop';
  if (/^Script error\.?$/i.test(message)) return 'opaque script';
  if (name === 'ChunkLoadError' || /Loading (CSS )?chunk .+ failed|dynamically imported module/i.test(message)) return 'chunk load';
  if (name === 'QuotaExceededError') return 'storage full';
  if (/localStorage|sessionStorage|access to storage|indexedDB/i.test(message)) return 'storage blocked';
  if (/hydration|Minified React error #(?:418|423|425)\b/i.test(message)) return 'hydration';
  if (/removeChild|insertBefore/.test(message)) return 'DOM mismatch';
  if (/cannot read properties of (undefined|null)|is not an object \(evaluating/i.test(message)) return 'undefined property';
  if (/failed to fetch|networkerror when attempting|load failed/i.test(message)) return 'failed fetch';
  switch (name) {
    case 'Error': case 'TypeError': case 'ReferenceError': case 'RangeError':
    case 'SyntaxError': case 'SecurityError': case 'DOMException': return name;
    default: return trap === 'promise' ? 'unhandled rejection' : trap === 'window' ? 'page error' : 'render error';
  }
}

// Keep only a same-origin compiled asset hash and numeric offsets. Never send the
// exception, stack, URL, user-agent string, account details or route parameters.
export function pageContext(reason: unknown, trap: NonNullable<BrowserContext['trap']>, event?: ErrorEvent): BrowserContext {
  const result: BrowserContext = { screen: screenFor(window.location.pathname), signal: 'page error', trap };
  try {
    const ua = window.navigator.userAgent;
    result.platform = /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS'
      : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'other';
    result.browser = /; wv\)|FBAN|Instagram/.test(ua) ? 'WebView' : /Edg(?:A|iOS)?\//.test(ua) ? 'Edge'
      : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Safari/.test(ua) ? 'Safari' : 'other';
    const err = reason as { name?: unknown; message?: unknown; stack?: unknown } | null;
    const msg = typeof err?.message === 'string' ? err.message : event?.message || (typeof reason === 'string' ? reason : '');
    result.signal = classify(typeof err?.name === 'string' ? err.name : '', msg.slice(0,1024), trap);
    const frame = typeof err?.stack === 'string' ? err.stack.slice(0,4096).split('\n').slice(1)
      .map(line => line.match(/((?:https?|[a-z]+-extension):\/\/[^\s()]+):(\d+):(\d+)\)?$/)).find(Boolean) : null;
    const file = event?.filename || frame?.[1];
    result.source = 'unknown';
    if (!file) return result;
    const url = new URL(file, window.location.origin);
    result.source = url.protocol.endsWith('-extension:') ? 'extension'
      : url.origin !== window.location.origin ? 'external' : 'first party';
    if (result.source === 'first party' && url.pathname.startsWith('/_next/static/chunks/')) {
      result.source = 'bundle';
      const hash = url.pathname.match(/(?:-|\/)([a-f0-9]{16})\.js$/)?.[1];
      const label = [hash, event?.filename ? event.lineno : frame?.[2], event?.filename ? event.colno : frame?.[3]].join(':');
      if (validBundle(label)) result.bundle = label;
    }
  } catch { /* Browser APIs or an arbitrary rejection value can themselves throw. */ }
  return result;
}
