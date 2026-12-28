'use client';
import { studentError, paymentError } from '@/lib/user-errors';

import { useState } from 'react';
import Script from 'next/script';
import Link from 'next/link';
import { matchesPlan, signupForPlan, type IntlSelection } from '@/lib/intl-checkout';
import { OfferNotice, usePracticeAccess } from '@/components/practice-offer';
import { friendMinor } from '@/lib/friend-pricing';
import { formatMinor } from '@/lib/market';
import { intlPriceFor } from '@/lib/pricing-intl';
import { usButton } from '@/components/us/ui';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { useUser } from '@/components/user-context';
import { useTrackAction } from '@/hooks/use-track-action';
import TrackPageAction from '@/components/analytics/track-page-action';
import IntlPlanCards from '@/components/intl/intl-plan-cards';
import { BILLING_PERIOD_LABELS, type BillingPeriod } from '@/lib/billing';

/**
 * /upgrade for an international (US / Europe) account.
 *
 * Deliberately a separate component from the India page rather than a pile of
 * conditionals inside it: the India checkout (coupons, rupee copy, GD and
 * Deck Vault features) stays byte-for-byte what it was.
 *
 * Public pricing carries an explicit USD/EUR selection. Generic upgrades
 * use the account market. Neither flow supplies its own amount.
 */
export default function IntlUpgrade({ selection }: { selection?: IntlSelection }) {
  const { user, tier, refresh, currency } = useUser();
  const router = useRouter();
  const trackAction = useTrackAction();
  const [loading, setLoading] = useState<string | null>(null);
  const [chosenPeriod, setPeriod] = useState<BillingPeriod>('monthly');
  const period = selection?.period ?? chosenPeriod;
  const intlCurrency = selection?.currency ?? (currency === 'EUR' ? 'EUR' : 'USD');

  const access = usePracticeAccess();
  const friend = intlCurrency === 'USD' && !!access?.friend_offer;
  const purchasedPeriod: BillingPeriod | null = (() => {
    if (tier === 'free') return null;
    const started = user?.subscription_started_at ? new Date(user.subscription_started_at).getTime() : null;
    const expires = user?.subscription_expires_at ? new Date(user.subscription_expires_at).getTime() : null;
    if (started === null || expires === null) return null;
    return (expires - started) / 86_400_000 < 60 ? 'monthly' : 'quarter';
  })();

  const expiresOn = user?.subscription_expires_at
    ? new Date(user.subscription_expires_at).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })
    : null;

  const handleUpgrade = async (target: 'lite' | 'pro') => {
    if (user?.admin_preview) {
      // Admin "view as US" is display-only.
      toast.info('Admin preview: checkout is disabled. Exit the preview to use your real account.');
      return;
    }
    if (!user || user.is_guest) {
      toast.error('Please log in to upgrade.');
      router.push(selection ? signupForPlan(selection) : '/login?next=%2Fupgrade');
      return;
    }
    if (friend && access?.plan && access.plan !== [intlCurrency,target,period].join('/')) {
      toast.info('Your invite is reserved for ' + access.plan.split('/').join(' / ') + '. Select that option to resume.');
      return;
    }
    try {
      setLoading(target);
      trackAction('initiate_checkout', 'payment', `${target} ${period}`, { tier: target, period, currency: intlCurrency });
      const res = await fetch('/api/razorpay/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tier: target, period,
          ...(friend ? {friendOffer:true} : {}),
          ...(selection ? { internationalCurrency: selection.currency } : {}),
        }),
      });
      const data = await res.json();
      if (res.status === 409 && friend) {
        toast.info('Refresh pricing to see your reserved plan or current offer.');
        setLoading(null);
        return;
      }
      if (!res.ok) throw new Error(data.error || 'Failed to create order');
      if (!matchesPlan(data, { tier: target, period, currency: intlCurrency }, friend)) {
        throw new Error('The order does not match the displayed price. Reload pricing before paying.');
      }

      if (typeof window === 'undefined' || !window.Razorpay) {
        throw new Error('Checkout is still loading. Please try again in a moment.');
      }

      const rzp = new window.Razorpay({
        key: data.key_id || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
        amount: data.amount,
        currency: data.currency,
        name: 'MECE Case Interview Prep',
        description: `${target === 'pro' ? 'Pro' : 'Lite'} • ${BILLING_PERIOD_LABELS[period]}`,
        order_id: data.id,
        handler: async (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          try {
            if (response.razorpay_order_id !== data.id) {
              toast.error('Order mismatch. Check payment status with support before retrying.');
              return;
            }
            const verifyRes = await fetch('/api/razorpay/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                razorpay_order_id: data.id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                tier: target,
                period,
              }),
            });
            const verifyData = await verifyRes.json();
            if (verifyRes.ok) {
              toast.success(`You're on ${target === 'pro' ? 'Pro' : 'Lite'}. Welcome aboard!`);
              trackAction('complete_payment', 'payment', target, { amount_minor: data.amount, currency: data.currency });
              await refresh();
              router.push('/dashboard');
            } else {
              toast.error(paymentError());
            }
          } catch {
            toast.error(paymentError());
          } finally {
            setLoading(null);
          }
        },
        prefill: { name: user.name || '', email: user.email || '' },
        theme: { color: '#0F172A' },
        modal: {
          ondismiss: () => {
            setLoading(null);
            toast.info('Payment cancelled.');
          },
        },
      });
      rzp.on('payment.failed', (response: { error?: { description?: string } }) => {
        toast.error(paymentError());
        setLoading(null);
      });
      rzp.open();
    } catch (err) {
      toast.error(studentError(err, 'Something went wrong.'));
      setLoading(null);
    }
  };

  if (selection) {
    const { tier: plan } = selection;
    const list = 100 * intlPriceFor(plan, period, intlCurrency);
    const price = formatMinor(friend ? friendMinor(list) : list, intlCurrency);
    const included = tier === 'pro' && plan === 'lite';
    const active = tier === plan && purchasedPeriod === period;
    return (
      <main className="mx-auto max-w-lg px-5 py-16">
        <TrackPageAction action="view_pricing" category="pricing" />
        <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" />
        <Link className="text-sm text-muted-foreground underline" href="/us/pricing">Change plan or currency</Link>
        <section className="mt-5 space-y-6 rounded-2xl border bg-card p-7 shadow-sm">
          <h1 className="text-2xl font-semibold tracking-tight">MECE {plan === 'pro' ? 'Pro' : 'Lite'}</h1>
          {intlCurrency === 'USD' && <OfferNotice access={access} />}
          <div className="flex items-baseline justify-between border-b pb-5">
            <span>{period === 'quarter' ? '3 months' : '1 month'} of access</span>
            <strong className="text-xl">{price} {intlCurrency}</strong>
          </div>
          <p className="text-sm text-muted-foreground">One payment through Razorpay. No automatic renewal.</p>
          {currency === 'INR' && <p className="text-sm">Your account uses the India case bank. Paying in {intlCurrency} keeps that case bank. Contact team@mece.in if you need US content.</p>}
          <button type="button" className={usButton('primary', 'md', 'w-full')}
            disabled={access === undefined || !!loading || included || active} onClick={() => handleUpgrade(plan)}>
            {included ? 'Included in Pro' : active ? 'Your current plan' : loading ? 'Opening checkout...' : `Pay ${price} ${intlCurrency}`}
          </button>
        </section>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-muted px-4 py-10">
      <TrackPageAction action="view_pricing" category="pricing" />
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />
      <main className="container mx-auto max-w-5xl space-y-10">
        <div className="flex animate-fade-in flex-col items-center justify-center text-center">
          <p className="mb-2 text-xs font-medium uppercase tracking-widest text-muted-foreground">Plans</p>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Choose your plan.</h1>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground">
            Start free with today&apos;s case and market sizing question. Upgrade when you want the full US case
            bank, unlimited re-attempts and worked case figures.
          </p>
        </div>

        {tier !== 'free' && (
          <div className="-mt-4 flex justify-center">
            <p className="rounded-lg border border-border bg-card px-4 py-2 text-sm text-muted-foreground">
              You&apos;re on <b className="text-foreground">{tier === 'pro' ? 'Pro' : 'Lite'}</b>
              {purchasedPeriod && <> &middot; {BILLING_PERIOD_LABELS[purchasedPeriod]} plan</>}
              {expiresOn ? <> &middot; access until {expiresOn}</> : <> &middot; no expiry date</>}
            </p>
          </div>
        )}

        {intlCurrency === 'USD' && <OfferNotice access={access} />}
        <IntlPlanCards
          friend={friend}
          checking={access === undefined}
          currency={intlCurrency}
          period={period}
          onPeriod={setPeriod}
          mode="checkout"
          onUpgrade={handleUpgrade}
          loading={loading}
          current={tier}
          currentPeriod={purchasedPeriod}
        />
      </main>
    </div>
  );
}
