/**
 * Email transport + unsubscribe-token helpers.
 *
 * Transactional (receipts) → Gmail / Google Workspace SMTP via nodemailer
 * (low volume, sent from your team@ address). Bulk (admin broadcasts) → Resend
 * HTTP API (better deliverability at volume). Both are graceful NO-OPS when
 * their env vars aren't set, so a deploy never breaks before email is configured.
 *
 * Server-only. Never import into a client component.
 */
import crypto from 'crypto';
import nodemailer from 'nodemailer';
import { upgradeReceiptEmail, welcomeEmail, type UpgradeReceiptData } from './templates';

const EMAIL_FROM = process.env.EMAIL_FROM || 'MECE <team@mece.in>';
// Same variable lib/seo.ts reads, and the SAME default — it said 'https://mece.in'
// while seo.ts said 'https://www.mece.in', so every link in every email pointed at
// a 308 redirect. Read here rather than imported from lib/seo.ts on purpose: that
// module pulls in the casebook tree, which has no business in an email cold start.
const SITE_URL = ((process.env.NEXT_PUBLIC_SITE_URL || '').trim() || 'https://www.mece.in')
  .replace(/\/+$/, '');

/** Crude HTML → plaintext for the alt part. An email that carries a text/plain
 *  part scores far better with spam filters than an HTML-only one; this is a
 *  good-enough fallback when the caller didn't supply its own text. */
function htmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<head[\s\S]*?<\/head>/gi, '')
    .replace(/<\/(p|div|tr|h1|h2|h3|li|table)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&middot;/g, ' · ').replace(/&amp;/g, '&')
    .replace(/&#8377;/g, 'Rs ').replace(/&rsquo;/g, "'").replace(/&mdash;/g, ' — ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** RFC 2369 / 8058 one-click unsubscribe headers for a per-recipient unsub URL. */
function unsubHeaders(url?: string): Record<string, string> {
  return url ? { 'List-Unsubscribe': `<${url}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : {};
}

export interface SendResult {
  sent: boolean;
  skipped?: boolean;
  error?: string;
}

/** Parse a concise human-readable error message from a failed Resend API response. */
async function resendErrorDetail(res: Response): Promise<{ detail: string; rawBody: string }> {
  const rawBody = await res.text().catch(() => '');
  let detail = rawBody;
  try {
    const j = JSON.parse(rawBody);
    detail = String(j?.message || j?.error?.message || j?.name || rawBody);
  } catch {
    /* not JSON — keep the raw text */
  }
  return {
    detail: `Resend ${res.status}: ${detail.replace(/\s+/g, ' ').slice(0, 240)}`,
    rawBody,
  };
}

/** Transactional send via Gmail / Workspace SMTP, falling back to Resend HTTP API. */
export async function sendTransactional(msg: {
  to: string;
  subject: string;
  html: string;
  text?: string;
}): Promise<SendResult> {
  const text = msg.text || htmlToText(msg.html);
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (user && pass) {
    try {
      const transporter = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: { user, pass },
      });
      await transporter.sendMail({
        from: EMAIL_FROM,
        to: msg.to,
        subject: msg.subject,
        html: msg.html,
        text,
      });
      return { sent: true };
    } catch (e: any) {
      console.error('[email] transactional send failed:', e?.message || e);
      return { sent: false, error: e?.message || 'send failed' };
    }
  }

  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: EMAIL_FROM,
          to: [msg.to],
          subject: msg.subject,
          html: msg.html,
          text,
        }),
      });
      if (res.ok) return { sent: true };
      const { detail, rawBody } = await resendErrorDetail(res);
      console.error('[email] resend transactional failed:', res.status, rawBody);
      return { sent: false, error: detail };
    } catch (e: any) {
      console.error('[email] resend transactional error:', e?.message || e);
      return { sent: false, error: `Resend unreachable: ${e?.message || e}` };
    }
  }

  console.warn('[email] no transactional transport configured (need GMAIL_USER + GMAIL_APP_PASSWORD, or RESEND_API_KEY)');
  return {
    sent: false,
    skipped: true,
    error: 'Email not configured. Set GMAIL_USER + GMAIL_APP_PASSWORD or RESEND_API_KEY.',
  };
}

/** Compose + send the branded upgrade receipt. Never throws. */
export async function sendUpgradeReceipt(to: string, data: UpgradeReceiptData): Promise<SendResult> {
  if (!to) return { sent: false, skipped: true };
  const { subject, html, text } = upgradeReceiptEmail(data);
  return sendTransactional({ to, subject, html, text });
}

/** Compose + send the one-time welcome email (on onboarding completion). */
export async function sendWelcomeEmail(to: string, data: { name?: string | null; intl?: boolean }): Promise<SendResult> {
  if (!to) return { sent: false, skipped: true };
  const { subject, html, text } = welcomeEmail(data);
  return sendTransactional({ to, subject, html, text });
}

export interface BulkMessage {
  to: string;
  subject: string;
  html: string;
  text?: string;
  /** Per-recipient unsubscribe URL → List-Unsubscribe (one-click) header. */
  listUnsubscribe?: string;
  /**
   * Reply-To. Worth setting on anything that invites an answer: a reply is the
   * strongest positive engagement signal a mailbox provider can observe, and it
   * is the one deliverability lever that also hands you the thing you actually
   * wanted — a sentence from a real user.
   */
  replyTo?: string;
}
export interface BulkResult {
  sent: number;
  failed: number;
  skipped?: boolean;
  error?: string;
}

/**
 * Bulk send. Two transports, chosen automatically:
 *   1. If RESEND_API_KEY is set → Resend batch API (best deliverability at volume).
 *   2. Otherwise → FREE fallback over Gmail / Google Workspace SMTP (the same
 *      credentials transactional receipts already use). No paid service needed.
 *
 * The SMTP fallback sends sequentially through one pooled connection with a
 * gentle throttle, so it stays within Gmail's limits (~500/day on consumer
 * Gmail, ~2000/day on Workspace). It is intended for MECE's scale (tens–low
 * hundreds of recipients per send). For a very large list, send in segments,
 * or set RESEND_API_KEY to switch to the volume path automatically.
 */
/**
 * One POST to Resend's batch endpoint, paced and retried.
 *
 * Resend allows only a couple of requests per second per account. The lifecycle
 * job sends one request per recipient at small volumes (so each row gets its own
 * exact status), which meant four test emails fired back to back: the first was
 * accepted and the other three came back 429 and were recorded as failures.
 * So: never start a request within RESEND_GAP_MS of the previous one, and when a
 * 429 or a 5xx does come back, wait as long as the response asks and try again.
 */
const RESEND_GAP_MS = 600;
let lastResendAt = 0;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function resendPost(key: string, batch: unknown[]): Promise<Response> {
  let res: Response | null = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    const wait = lastResendAt + RESEND_GAP_MS - Date.now();
    if (wait > 0) await pause(wait);
    lastResendAt = Date.now();
    res = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(batch),
    });
    if (res.status !== 429 && res.status < 500) return res;
    if (attempt === 3) break;
    const asked = Number(res.headers.get('retry-after'));
    await pause(Number.isFinite(asked) && asked > 0 ? Math.min(asked * 1000, 5000) : 1000 * (attempt + 1));
  }
  return res as Response;
}

export async function sendBulk(messages: BulkMessage[]): Promise<BulkResult> {
  const key = process.env.RESEND_API_KEY;
  if (key) {
    let sent = 0;
    let failed = 0;
    // The provider's own words. Without this a rejected send (unverified domain,
    // bad key, test-mode recipient limit) reached the admin page as a bare
    // "1 failed", which is the one moment the reason is needed.
    let firstError: string | undefined;
    for (let i = 0; i < messages.length; i += 100) {
      const batch = messages.slice(i, i + 100).map((m) => ({
        from: EMAIL_FROM,
        to: [m.to],
        subject: m.subject,
        html: m.html,
        text: m.text || htmlToText(m.html),
        headers: unsubHeaders(m.listUnsubscribe),
        // Resend's field name is snake_case; omitted entirely when unset so the
        // payload is unchanged for every existing caller.
        ...(m.replyTo ? { reply_to: m.replyTo } : {}),
      }));
      try {
        const res = await resendPost(key, batch);
        if (res.ok) {
          sent += batch.length;
        } else {
          failed += batch.length;
          const { detail, rawBody } = await resendErrorDetail(res);
          if (!firstError) firstError = detail;
          console.error('[email] resend batch failed:', res.status, rawBody);
        }
      } catch (e: any) {
        failed += batch.length;
        if (!firstError) firstError = `Resend unreachable: ${e?.message || e}`;
        console.error('[email] resend batch error:', e?.message || e);
      }
    }
    return { sent, failed, ...(firstError ? { error: firstError } : {}) };
  }

  // FREE fallback — Gmail / Workspace SMTP via nodemailer.
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) {
    console.warn('[email] no bulk transport configured (need RESEND_API_KEY, or GMAIL_USER + GMAIL_APP_PASSWORD)');
    return {
      sent: 0,
      failed: messages.length,
      skipped: true,
      error: 'Email not configured. Set GMAIL_USER + GMAIL_APP_PASSWORD (free) or RESEND_API_KEY.',
    };
  }

  let sent = 0;
  let failed = 0;
  let firstError: string | undefined;
  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user, pass },
    pool: true,
    maxConnections: 1,
    maxMessages: 100,
  });
  try {
    // Verify the connection ONCE. A bad app password otherwise fails on every
    // single message, wasting the whole function budget before reporting it.
    try {
      await transporter.verify();
    } catch (e: any) {
      transporter.close();
      return {
        sent: 0,
        failed: messages.length,
        skipped: true,
        error: `SMTP connection failed (${e?.message || e}). Check GMAIL_USER / GMAIL_APP_PASSWORD.`,
      };
    }
    for (let i = 0; i < messages.length; i++) {
      const m = messages[i];
      try {
        await transporter.sendMail({
          from: EMAIL_FROM,
          to: m.to,
          subject: m.subject,
          html: m.html,
          text: m.text || htmlToText(m.html),
          headers: unsubHeaders(m.listUnsubscribe),
          ...(m.replyTo ? { replyTo: m.replyTo } : {}),
        });
        sent += 1;
      } catch (e: any) {
        failed += 1;
        if (!firstError) firstError = e?.message || String(e);
        console.error('[email] smtp bulk send failed for', m.to, '-', e?.message || e);
      }
      // Gentle throttle so a burst does not trip Gmail's rate limiter — but not
      // after the final message, and small enough to stay within the function
      // budget for a few-hundred-recipient send.
      if (i < messages.length - 1) await new Promise((r) => setTimeout(r, 120));
    }
  } finally {
    transporter.close();
  }
  // Surface the cause when nothing got through (e.g. rate-limited, all bounced).
  return { sent, failed, error: sent === 0 && firstError ? firstError : undefined };
}

// ---------------------------------------------------------------------------
// Unsubscribe token — HMAC of the user id, so no DB token storage is needed.
// ---------------------------------------------------------------------------
function unsubSecret(): string {
  return process.env.UNSUBSCRIBE_SECRET || process.env.RAZORPAY_KEY_SECRET || 'mece-unsub-fallback-secret';
}

export function makeUnsubToken(userId: string): string {
  const sig = crypto.createHmac('sha256', unsubSecret()).update(userId).digest('hex').slice(0, 32);
  return `${Buffer.from(userId).toString('base64url')}.${sig}`;
}

export function verifyUnsubToken(token: string | null | undefined): string | null {
  if (!token || !token.includes('.')) return null;
  const [b64, sig] = token.split('.');
  let userId: string;
  try {
    userId = Buffer.from(b64, 'base64url').toString('utf8');
  } catch {
    return null;
  }
  const expected = crypto.createHmac('sha256', unsubSecret()).update(userId).digest('hex').slice(0, 32);
  const a = Buffer.from(sig || '');
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return userId;
}

export function unsubscribeUrl(userId: string): string {
  return `${SITE_URL}/api/unsubscribe?token=${encodeURIComponent(makeUnsubToken(userId))}`;
}
