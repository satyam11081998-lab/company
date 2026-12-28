import { studentError } from '@/lib/user-errors';
/**
 * Browser client for Interview Intelligence (II).
 *
 * Two deployments, chosen by env — no code change between them:
 *  - HOST MODE (default, free): II runs inside the MECE backend at <NEXT_PUBLIC_API_URL>/ii.
 *    Calls carry the user's Supabase access token, exactly like every other backend call;
 *    the backend verifies it and tells II who the user is.
 *  - STANDALONE: if NEXT_PUBLIC_II_API_URL is set, II is its own service and calls carry a
 *    short-lived signed assertion minted by /api/interview-intelligence/token (contract C10);
 *    the Supabase token is never sent to II.
 * Either way II decides access itself — nothing here (or in the UI) grants access.
 */

import { createClient } from '@/lib/supabase/client';
import type {
  AccessGrantRow, AdminOverview, IIDocument, IIMe, IIMessage, IIPlans, IIProgressHistory, IISession,
  InterviewConfigInput, ReportResponse, TurnResponse,
} from './types';

const STANDALONE_URL = (process.env.NEXT_PUBLIC_II_API_URL || '').replace(/\/$/, '');
const ASSERTION_MODE = STANDALONE_URL.length > 0;
const BASE = ASSERTION_MODE
  ? STANDALONE_URL
  : `${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000').replace(/\/$/, '')}/ii`;

export class IIError extends Error {
  code: string;
  status: number;
  extra: Record<string, unknown>;
  constructor(status: number, code: string, message: string, extra: Record<string, unknown> = {}) {
    super(studentError(message, 'We could not complete that interview step. Please try again.', status));
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

/** Always true in host mode: whether II is switched on is the backend's answer (503 if not). */
export function isConfigured(): boolean {
  return BASE.length > 0;
}

/* ---------------------------------------------------------------- token cache */
let cached: { token: string; exp: number } | null = null;
let inflight: Promise<string> | null = null;

async function mintToken(): Promise<string> {
  const r = await fetch('/api/interview-intelligence/token', { cache: 'no-store', credentials: 'same-origin' });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    throw new IIError(r.status, body?.error || 'token_failed',
      body?.message || 'Could not start a secure Interview Intelligence session.');
  }
  cached = { token: body.token as string, exp: Number(body.expires_at) };
  return cached.token;
}

async function assertionToken(force = false): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (!force && cached && cached.exp - now > 60) return cached.token;
  if (!inflight) inflight = mintToken().finally(() => { inflight = null; });
  return inflight;
}

/** Host mode: the Supabase session token (refreshed once if the backend rejected it). */
async function sessionToken(force = false): Promise<string> {
  const supabase = createClient();
  const { data } = force ? await supabase.auth.refreshSession() : await supabase.auth.getSession();
  const t = data.session?.access_token;
  if (!t) throw new IIError(401, 'not_signed_in', 'Please sign in to use Interview Intelligence.');
  return t;
}

function token(force = false): Promise<string> {
  return ASSERTION_MODE ? assertionToken(force) : sessionToken(force);
}

/* ---------------------------------------------------------------- core fetch */
type Opts = { method?: string; json?: unknown; form?: FormData; raw?: boolean; accept202?: boolean };

async function call<T>(path: string, opts: Opts = {}, retried = false): Promise<T> {
  if (!BASE) throw new IIError(503, 'not_configured', 'Interview Intelligence is not available yet.');
  const headers: Record<string, string> = { Authorization: `Bearer ${await token(retried)}` };
  let body: BodyInit | undefined;
  if (opts.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.json);
  } else if (opts.form) {
    body = opts.form;
  }
  let r: Response;
  try {
    r = await fetch(`${BASE}${path}`, { method: opts.method || 'GET', headers, body, cache: 'no-store' });
  } catch {
    throw new IIError(0, 'network', 'We could not reach Interview Intelligence. Check your connection and try again.');
  }
  if (r.status === 401 && !retried) {
    // Token expired (assertion rotated / Supabase session refreshed): get a fresh one once.
    cached = null;
    return call<T>(path, opts, true);
  }
  if (opts.raw) {
    if (!r.ok) throw await asError(r);
    return r as unknown as T;
  }
  if (r.status === 204) return undefined as T;
  if (r.status === 202 && opts.accept202) return (await r.json()) as T;
  if (!r.ok) throw await asError(r);
  return (await r.json()) as T;
}

async function asError(r: Response): Promise<IIError> {
  const body = await r.json().catch(() => null);
  const e = body?.error;
  if (e && typeof e === 'object') {
    const { code, message, ...extra } = e as { code: string; message: string };
    return new IIError(r.status, code || 'error', message || 'Something went wrong.', extra);
  }
  return new IIError(r.status, 'error', r.status >= 500 ? 'The service had a problem. Please try again.' : 'Request failed.');
}

/* ---------------------------------------------------------------- candidate API */
export const ii = {
  me: () => call<IIMe>('/v1/me'),
  /** Cheap nav check: may this user open Interview Intelligence? (see useAccess.ts) */
  access: () => call<{ allowed: boolean; via: string | null; is_admin: boolean; nav?: boolean }>('/v1/access'),

  documents: (kind?: 'cv' | 'jd') => call<{ documents: IIDocument[] }>(`/v1/documents${kind ? `?kind=${kind}` : ''}`),
  document: (id: string) => call<IIDocument>(`/v1/documents/${id}`),
  upload: (kind: 'cv' | 'jd', file: File) => {
    const f = new FormData();
    f.append('kind', kind);
    f.append('file', file);
    return call<IIDocument>('/v1/documents', { method: 'POST', form: f });
  },
  pasteJD: (text: string) => call<IIDocument>('/v1/documents/text', { method: 'POST', json: { kind: 'jd', text } }),
  deleteDocument: (id: string) => call<void>(`/v1/documents/${id}`, { method: 'DELETE' }),

  sessions: () => call<{ sessions: IISession[] }>('/v1/sessions'),
  session: (id: string) => call<IISession>(`/v1/sessions/${id}`),
  createSession: (cvId: string, jdId: string, config: InterviewConfigInput) =>
    call<IISession>('/v1/sessions', { method: 'POST', json: { cv_document_id: cvId, jd_document_id: jdId, config } }),
  room: (id: string) => call<{ session: IISession; progress: TurnResponse['session']; messages: IIMessage[] }>(
    `/v1/sessions/${id}/room`),
  start: (id: string) => call<TurnResponse>(`/v1/sessions/${id}/start`, { method: 'POST' }),
  turn: (id: string, body: { client_turn_id: string; content: string; kind?: 'text' | 'voice';
                              answer_ms?: number; skip?: boolean }) =>
    call<TurnResponse>(`/v1/sessions/${id}/turns`, { method: 'POST', json: body }),
  pause: (id: string) => call<{ session: TurnResponse['session'] }>(`/v1/sessions/${id}/pause`, { method: 'POST' }),
  resume: (id: string) => call<TurnResponse>(`/v1/sessions/${id}/resume`, { method: 'POST' }),
  end: (id: string) => call<{ session: TurnResponse['session'] }>(`/v1/sessions/${id}/end`, { method: 'POST' }),
  abandon: (id: string) => call<{ session: TurnResponse['session'] }>(`/v1/sessions/${id}/abandon`, { method: 'POST' }),
  transcript: (id: string) => call<{ messages: IIMessage[] }>(`/v1/sessions/${id}/transcript`),
  report: (id: string) => call<ReportResponse>(`/v1/sessions/${id}/report`, { accept202: true }),
  reattempt: (id: string, target_competencies: string[], duration_minutes?: number) =>
    call<IISession>(`/v1/sessions/${id}/reattempt`, { method: 'POST', json: { target_competencies, duration_minutes } }),
  progress: () => call<IIProgressHistory>('/v1/progress'),
  /** The plans page (404 for anyone without Interview Intelligence — it is not public). */
  plans: () => call<IIPlans>('/v1/plans'),
  planInterest: (plan: 'ultra' = 'ultra') =>
    call<{ ok: boolean; interested: boolean }>('/v1/plans/interest', { method: 'POST', json: { plan } }),

  transcribe: (audio: Blob) => {
    const f = new FormData();
    f.append('audio', audio, 'answer.webm');
    return call<{ text: string }>('/v1/voice/transcribe', { method: 'POST', form: f });
  },
  speak: async (text: string, voice?: string): Promise<Blob> => {
    const r = await call<Response>('/v1/voice/speak', { method: 'POST', json: { text, voice }, raw: true });
    return r.blob();
  },
  /** Mint a live-call (OpenAI Realtime) secret for this interview; 403/503 = use standard voice. */
  liveSession: (sessionId: string, voice?: string) => call<LiveSession>('/v1/voice/live', {
    method: 'POST', json: { session_id: sessionId, voice } }),
  /** Meter one spoken response of a live call (fire and forget). */
  liveUsage: (sessionId: string, usage: unknown, kind: string) => call<void>('/v1/voice/live/usage', {
    method: 'POST', json: { session_id: sessionId, usage, kind } }),
  /** Mint a Gemini Live token for this interview (session config `tier`, 0 = most tuned). */
  geminiSession: (sessionId: string, voice?: string, tier = 0) => call<GeminiSession>('/v1/voice/gemini', {
    method: 'POST', json: { session_id: sessionId, voice, tier } }),
  /** Meter a stretch of a Gemini call (fire and forget). */
  geminiUsage: (sessionId: string, secondsIn: number, secondsOut: number) => call<void>('/v1/voice/gemini/usage', {
    method: 'POST', json: { session_id: sessionId, seconds_connected: secondsIn, seconds_spoken: secondsOut } }),
};

export interface GeminiSession {
  token: string;
  ws_url: string;
  model: string;
  voice: string;
  setup: Record<string, unknown>;
  tier: number;
  tiers: number;
  max_session_s: number;
}

export interface AiRoutingStage {
  id: string;
  label: string;
  default: string;
  current: string;
  /** II_MODEL_ROUTES on the server pins this stage; the setting here has no effect. */
  env_override: boolean;
  /** Models tried in order (the next one only if the previous fails). */
  chain: { provider: string; model: string; configured: boolean }[];
}

export interface AiRoutingPresetMeta {
  label: string;
  provider: string | null;
  model: string | null;
  configured: boolean;
}

export interface AiRouting {
  stages: AiRoutingStage[];
  presets: Record<string, string>;
  preset_meta?: Record<string, AiRoutingPresetMeta>;
  providers: Record<string, boolean>;
  gemini_model: string;
}

export interface LiveSession {
  client_secret: string;
  expires_at: number | null;
  model: string;
  voice: string;
  max_session_s: number;
  say_prefix: string;
}

/* ---------------------------------------------------------------- admin API */
/** test = full access · trial = the free interview (once) · ultra = Ultra, given by an admin. */
export type GrantType = 'test' | 'trial' | 'ultra';

export interface AdminPlans {
  config: { visibility: 'access' | 'off'; trial_open: boolean; trial_minutes: number; trial_max_prepared: number;
            ultra_price_inr: number; ultra_monthly_interviews: number;
            trial_voice_engine: 'same' | 'realtime' | 'gemini' | 'standard';
            pro_limits?: boolean; pro_interview_minutes?: number; pro_monthly_interviews?: number;
            pro_voice_engine?: 'same' | 'realtime' | 'gemini' | 'standard' };
  grants: Record<string, number>;
  last_90_days: Record<'trial' | 'ultra', { prepared: number; started: number; completed: number }>
    & { pro?: { prepared: number; started: number; completed: number } };
  interest: { ultra: number; recent: { email: string; at: string; via: string | null }[] };
}

export const iiAdmin = {
  grants: () => call<{ grants: AccessGrantRow[] }>('/v1/admin/access-grants'),
  addGrant: (email: string, note = '', grant_type: GrantType = 'test') =>
    call<AccessGrantRow>('/v1/admin/access-grants', { method: 'POST', json: { email, note, grant_type } }),
  setGrant: (id: string, status: 'enabled' | 'disabled') =>
    call<AccessGrantRow>(`/v1/admin/access-grants/${id}`, { method: 'PATCH', json: { status } }),
  setGrantType: (id: string, grant_type: GrantType) =>
    call<AccessGrantRow>(`/v1/admin/access-grants/${id}`, { method: 'PATCH', json: { grant_type } }),
  plans: () => call<AdminPlans>('/v1/admin/plans'),
  deleteGrant: (id: string) => call<void>(`/v1/admin/access-grants/${id}`, { method: 'DELETE' }),
  config: () => call<{ flags: Record<string, unknown>; defaults: Record<string, unknown> }>('/v1/admin/config'),
  setConfig: (values: Record<string, unknown>) =>
    call<{ flags: Record<string, unknown> }>('/v1/admin/config', { method: 'PATCH', json: { values } }),
  overview: () => call<AdminOverview>('/v1/admin/overview'),
  sessions: (status?: string) => call<{ sessions: Record<string, any>[] }>(
    `/v1/admin/sessions${status ? `?status=${encodeURIComponent(status)}` : ''}`),
  session: (id: string) => call<Record<string, any>>(`/v1/admin/sessions/${id}`),
  modelRuns: (stage?: string) => call<{ runs: Record<string, any>[] }>(
    `/v1/admin/model-runs${stage ? `?stage=${encodeURIComponent(stage)}` : ''}`),
  evaluationRuns: () => call<{ runs: Record<string, any>[] }>('/v1/admin/evaluation-runs'),
  audit: () => call<{ entries: Record<string, any>[] }>('/v1/admin/audit'),
  driveRetry: () => call<{ requeued: number }>('/v1/admin/drive/retry-failed', { method: 'POST' }),
  aiRouting: () => call<AiRouting>('/v1/admin/ai-routing'),
  /** `preset` per stage; "default" puts a stage back to its default. */
  setAiRouting: (values: Record<string, string>) =>
    call<AiRouting>('/v1/admin/ai-routing', { method: 'PATCH', json: { values } }),
};

export function newTurnId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `t-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
