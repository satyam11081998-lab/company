import { notFound } from 'next/navigation';
import { INTL_MARKET_ACTIVE } from '@/lib/market';
import { isBillingPeriod } from '@/lib/billing';
import IntlUpgrade from '@/components/intl/intl-upgrade';

export const dynamic = 'force-dynamic';

export default function SelectedPlanPage({
  params: { currency, tier, period },
}: { params: { currency: string; tier: string; period: string } }) {
  if (!INTL_MARKET_ACTIVE || (currency !== 'USD' && currency !== 'EUR') ||
      (tier !== 'lite' && tier !== 'pro') || !isBillingPeriod(period)) notFound();
  return <IntlUpgrade selection={{ currency, tier, period }} />;
}
