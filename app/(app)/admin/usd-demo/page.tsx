import { demoMode } from '@/lib/usd-demo-server';
import { getCachedAuthUser, getCachedUserRow } from '@/lib/supabase/auth-cached';
import DemoCheckout from './demo-checkout';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'USD checkout check | MECE Admin', robots: { index: false } };

export default async function DemoPage() {
  const admin = await getCachedAuthUser();
  const row = admin ? await getCachedUserRow(admin.id) : null;
  if (!row?.is_admin || admin?.is_anonymous) return null;
  if (row.admin_preview) return <p>Exit market preview to use the USD payment check.</p>;
  return <DemoCheckout mode={demoMode()} />;
}
