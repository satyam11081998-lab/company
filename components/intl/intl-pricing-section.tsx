'use client';

import { useState } from 'react';
import IntlPlanCards from '@/components/intl/intl-plan-cards';
import type { BillingPeriod } from '@/lib/billing';

/**
 * Public international pricing (US landing + /us/pricing).
 * Bills globally outside India in USD; the selected tier and term travel
 * cleanly through authentication to Razorpay USD checkout.
 */
export default function IntlPricingSection() {
  const [period, setPeriod] = useState<BillingPeriod>('monthly');

  return <IntlPlanCards currency="USD" period={period} onPeriod={setPeriod} mode="public" />;
}
