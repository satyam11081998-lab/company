/**
 * Server-side Telegram admin alert (frontend twin of backend
 * `services/telegram_notify.py`, same env var names).
 *
 * Dedicated optional chat IDs let each alert stream live in its own chat, all
 * falling back to TELEGRAM_CHAT_ID / TELEGRAM_ADMIN_CHAT_ID when unset:
 *   feedback -> TELEGRAM_FEEDBACK_CHAT_ID (Iris questions, feedback, ratings)
 *   errors   -> TELEGRAM_ERRORS_CHAT_ID   (web & browser incidents)
 *   signups  -> TELEGRAM_SIGNUPS_CHAT_ID  (new people joining)
 *   admin    -> TELEGRAM_CHAT_ID / TELEGRAM_ADMIN_CHAT_ID
 *
 * ALWAYS fail-safe: a missing token, a Telegram outage or a malformed chat id
 * resolves to `false`. An alerting path that can throw is worse than no
 * alerting path, because it takes the caller down with it — and this one is
 * called from inside a payment webhook.
 */

const API_BASE = 'https://api.telegram.org/bot';

export type TelegramChannel = 'admin' | 'feedback' | 'errors' | 'signups';

const CHANNEL_ENV: Partial<Record<TelegramChannel, string>> = {
  feedback: 'TELEGRAM_FEEDBACK_CHAT_ID',
  errors: 'TELEGRAM_ERRORS_CHAT_ID',
  signups: 'TELEGRAM_SIGNUPS_CHAT_ID',
};

export function resolveTelegramChatId(channel: TelegramChannel = 'admin'): string | undefined {
  const envKey = CHANNEL_ENV[channel];
  const dedicated = envKey ? process.env[envKey]?.trim() : '';
  if (dedicated) return dedicated;
  return process.env.TELEGRAM_CHAT_ID?.trim() || process.env.TELEGRAM_ADMIN_CHAT_ID?.trim() || undefined;
}

export async function notifyAdmin(message: string, channel: TelegramChannel = 'admin'): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = resolveTelegramChatId(channel);
  if (!token || !chatId) {
    console.warn('[telegram] not configured');
    return false;
  }

  try {
    const res = await fetch(`${API_BASE}${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: message.slice(0,3900),
        disable_web_page_preview: true,
      }),
      // Never let a slow Telegram hold a payment webhook open.
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      console.error('[telegram] send failed', res.status);
      return false;
    }
    const acknowledged = (await res.json()).ok === true;
    if (!acknowledged) console.error('[telegram] message rejected');
    return acknowledged;
  } catch {
    console.error('[telegram] acknowledgement unavailable');
    return false;
  }
}
