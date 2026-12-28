import { cookies } from 'next/headers';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServiceClient } from '@/lib/supabase/service';

const key = 'mece-friend';
export const validCode = (code: string) => /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(code);
function sign(payload: string) {
  return createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!).update('invite-v1/' + payload).digest('hex');
}
export function rememberVisit(code: string) {
  if (!validCode(code)) return;
  const payload = code + '.' + Date.now();
  cookies().set(key, payload + '.' + sign(payload), {
    maxAge: 604800, httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/',
  });
}
export async function acceptVisit(uid: string) {
  const value = cookies().get(key)?.value;
  if (!value) return;
  const [code, time, sig] = value.split('.');
  if (!validCode(code) || !/^[0-9]{13}$/.test(time) || !/^[0-9a-f]{64}$/.test(sig || '') ||
      !timingSafeEqual(Buffer.from(sign(code + '.' + time)), Buffer.from(sig))) return;
  const { error } = await createServiceClient().rpc('mece_accept_invite', {
    p_user_id: uid, p_code: code, p_visit: new Date(Number(time)).toISOString(),
  });
  if (error) throw new Error('Invite unavailable');
  cookies().delete(key);
}
