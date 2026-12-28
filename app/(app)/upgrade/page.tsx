"use client";
import { studentError, paymentError } from '@/lib/user-errors';

import React, { useState } from "react";
import Script from "next/script";
import { Check, Star, Zap, ShieldCheck, Sparkles, Minus, Ticket, X } from "lucide-react";
import { OfferNotice, usePracticeAccess } from '@/components/practice-offer';
import { useUser } from "@/components/user-context";
import TeamsContactBanner from "@/components/teams-contact-banner";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { useTrackAction } from "@/hooks/use-track-action";
import TrackPageAction from "@/components/analytics/track-page-action";
import { VOICE_INTERVIEW_ENABLED } from "@/lib/constants";
import {
  BILLING_PERIODS,
  BILLING_PERIOD_LABELS,
  BILLING_PERIOD_SUFFIX,
  priceFor,
  perMonthEquivalent,
  discountedPaise,
  couponCoversTier,
  type BillingPeriod,
} from "@/lib/tier";

/** A validated coupon as returned by POST /api/coupons/validate. */
interface AppliedCoupon {
  code: string;
  pct: number;
  tierScope: string;
}

// Required for TS to know about Razorpay on window object
declare global {
  interface Window {
    Razorpay: any;
  }
}

export default function UpgradePage() {
  const { user, tier, refresh } = useUser();
  const router = useRouter();
  const trackAction = useTrackAction();
  const [loading, setLoading] = useState<string | null>(null);
  const [period, setPeriod] = useState<BillingPeriod>("monthly");
  const access = usePracticeAccess();
  const friend = !!access?.friend_offer;
  const [coupon, setCoupon] = useState<AppliedCoupon | null>(null);

  const handleUpgrade = async (target: "lite" | "pro") => {
    if (!user) {
      toast.error("Please log in to upgrade.");
      router.push("/login");
      return;
    }

    // Only send the coupon when it covers the tier being bought — applying a
    // Pro coupon and then clicking Lite must not error the Lite purchase.
    const activeCoupon = coupon && couponCoversTier(coupon.tierScope, target) ? coupon : null;

    if (friend && access?.plan && access.plan !== ['INR',target,period].join('/')) {
      toast.info('Your invite is reserved for ' + access.plan.split('/').join(' / ') + '. Select that option to resume.');
      return;
    }
    try {
      setLoading(target);
      trackAction('initiate_checkout', 'payment', `${target} ${period}`, { tier: target, period });
      const res = await fetch("/api/razorpay/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tier: target,
          period,
          ...(friend ? { friendOffer:true } : {}),
          ...(activeCoupon && !friend ? { coupon: activeCoupon.code } : {}),
        }),
      });

      const data = await res.json();
      if (res.status === 409 && friend) {
        toast.info('Refresh pricing to see your reserved plan or current offer.');
        setLoading(null);
        return;
      }

      if (!res.ok) {
        throw new Error(data.error || "Failed to create order");
      }

      const pct = friend ? 20 : activeCoupon?.pct;
      const expected = pct ? discountedPaise(target, period, pct) : priceFor(target,period) * 100;
      if (data.currency !== 'INR' || Number(data.amount) !== expected) {
        throw new Error("Currency changed. Please reload pricing before paying.");
      }

      // 2. Open Razorpay checkout
      const options = {
        key: data.key_id || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
        amount: data.amount,
        currency: data.currency,
        name: "MECE Placement Prep",
        description: `${target.toUpperCase()} • ${BILLING_PERIOD_LABELS[period]}`,
        order_id: data.id,
        handler: async function (response: any) {
          // 3. Verify signature on backend
          try {
            const verifyRes = await fetch("/api/razorpay/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpay_order_id: data.id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                tier: target,
                period,
                amount: data.amount,
              }),
            });

            const verifyData = await verifyRes.json();

            if (verifyRes.ok) {
              toast.success(`Successfully upgraded to ${target.toUpperCase()}!`);
              trackAction('complete_payment', 'payment', target, { amount_paise: data.amount, coupon: coupon?.code ?? null });
              await refresh(); // refresh user context to get updated subscription_tier
              router.push("/dashboard");
            } else {
              toast.error(paymentError());
            }
          } catch (err: any) {
            console.error(err);
            toast.error(paymentError());
          } finally {
            setLoading(null);
          }
        },
        prefill: {
          name: user.name || "",
          email: user.email || "",
        },
        theme: {
          color: "#0F172A", // match the navy color
        },
        modal: {
          ondismiss: function () {
            setLoading(null);
            toast.info("Payment cancelled.");
          },
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", function (response: any) {
        toast.error(paymentError());
        setLoading(null);
      });
      rzp.open();
    } catch (err: any) {
      console.error(err);
      toast.error(studentError(err, "Something went wrong."));
      setLoading(null);
    }
  };

  const current = tier; // effective tier: 'free' | 'lite' | 'pro'

  // The billing period isn't persisted, so infer it from the subscription window
  // (monthly ≈ 30d, quarter ≈ 91d, annual ≈ 365d). Used to mark "Current Plan" on
  // the EXACT tier + period the user holds — not on every period of that tier.
  const purchasedPeriod: BillingPeriod | null = (() => {
    if (current === "free") return null;
    const started = user?.subscription_started_at ? new Date(user.subscription_started_at).getTime() : null;
    const expires = user?.subscription_expires_at ? new Date(user.subscription_expires_at).getTime() : null;
    if (started === null || expires === null) return null; // permanent / comp grant
    const days = (expires - started) / 86_400_000;
    if (days < 60) return "monthly";
    return "quarter";
  })();

  /** The card's tier matches what the user holds — says nothing about duration. */
  const isCurrentTier = (cardTier: "free" | "lite" | "pro") => cardTier === current;

  /**
   * True only when the card's tier AND the selected period are what the user
   * actually holds.
   *
   * The null case is the whole point. `purchasedPeriod` is null whenever the
   * duration is unknowable — a comp grant from the admin panel writes
   * `subscription_expires_at: null`, so there is no window to measure. The
   * previous version returned `true` in that case, which meant an unknown
   * period matched EVERY period: a Pro comp-grant user saw "Current Plan" on
   * both the 1-month and the 3-month card at once, and neither was true.
   *
   * An unknown duration must therefore match NO duration. What the user is
   * owed instead is a plain statement of what they hold, which is the banner
   * below the header — that is feedback the per-card badge cannot give without
   * guessing.
   */
  const isCurrentPlan = (cardTier: "free" | "lite" | "pro") => {
    if (!isCurrentTier(cardTier)) return false;
    if (cardTier === "free") return true;
    if (purchasedPeriod === null) return false;
    return period === purchasedPeriod;
  };

  const expiresOn = user?.subscription_expires_at
    ? new Date(user.subscription_expires_at).toLocaleDateString("en-IN", {
        day: "numeric", month: "short", year: "numeric",
      })
    : null;

  return (
    <div className="min-h-screen bg-muted py-10 px-4">
      <TrackPageAction action="view_pricing" category="pricing" />
      {/* Load Razorpay SDK */}
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />

      <main className="container max-w-5xl mx-auto space-y-10">
        {/* Header */}
        <div className="flex flex-col items-center justify-center text-center animate-fade-in">
          <p className="text-xs font-medium text-muted-foreground tracking-widest uppercase mb-2">
            Pricing Plans
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            Choose your plan.
          </h1>
          <p className="text-sm text-muted-foreground max-w-lg mt-3 leading-relaxed">
            Start free with today's daily case and guesstimate. Upgrade when you want the full
            practice bank, GD briefs, and unlimited re-attempts.
          </p>
        </div>

        {/* Colleges & clubs — highlighted institutional group-access banner */}
        <TeamsContactBanner />

        {/* What the user currently holds. Shown once, above the toggle, because
            the plan you are on does not change when you flip the period —
            and because a comp grant has no duration to badge a card with. */}
        {current !== "free" && (
          <div className="-mt-4 flex justify-center">
            <p className="rounded-lg border border-border bg-card px-4 py-2 text-sm text-muted-foreground">
              You&apos;re on <b className="text-foreground">{current === "pro" ? "Pro" : "Lite"}</b>
              {purchasedPeriod && (
                <> &middot; {BILLING_PERIOD_LABELS[purchasedPeriod]} plan</>
              )}
              {expiresOn ? <> &middot; renews or ends {expiresOn}</> : <> &middot; no expiry date</>}
            </p>
          </div>
        )}

        {/* Billing period toggle */}
        <div className="flex justify-center -mt-4">
          <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-muted/40 p-1">
            {BILLING_PERIODS.map((p) => {
              const savePct = Math.round(
                (1 - perMonthEquivalent("pro", p) / priceFor("pro", "monthly")) * 100,
              );
              return (
                <button
                  key={p}
                  onClick={() => setPeriod(p)}
                  className={`px-4 h-9 rounded-md text-sm font-medium transition-colors ${
                    period === p
                      ? "bg-background text-foreground shadow-sm border border-border"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {BILLING_PERIOD_LABELS[p]}
                  {p !== "monthly" && savePct > 0 && (
                    <span className="ml-1.5 text-[11px] font-semibold text-success">save {savePct}%</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Coupon code (Deck Vault Rewards & co.) */}
        <OfferNotice access={access} />
        {!friend && <CouponBox coupon={coupon} onChange={setCoupon} />}

        {/* Pricing Cards — Free / Lite / Pro */}
        <div className="grid md:grid-cols-3 gap-5 items-stretch">
          {/* Free */}
          <div className="ui-card flex flex-col h-full animate-slide-up" style={{ animationDelay: "60ms" }}>
            <div className="p-6 border-b border-border flex flex-col">
              <div className="flex items-center gap-2 mb-2">
                <Sparkles className="h-4 w-4 text-muted-foreground" />
                <h2 className="text-lg font-bold text-foreground tracking-tight">Free</h2>
                {isCurrentPlan("free") && <CurrentTag />}
              </div>
              <p className="text-xs text-muted-foreground">Build the daily habit at no cost.</p>
              <div className="mt-6 flex items-baseline gap-1">
                <span className="font-mono text-3xl font-bold tabular-nums text-foreground tracking-tight">₹0</span>
                <span className="text-xs text-muted-foreground">/mo</span>
              </div>
            </div>
            <div className="p-6 flex-1 flex flex-col justify-between gap-8">
              <ul className="space-y-3">
                <FeatureItem text="Full Learn & Casebook library" />
                <FeatureItem text="Today's daily case & guesstimate" />
                <FeatureItem text="2 lifetime Learning starts within Free access" />
                <FeatureItem text="+1 bank case and +1 sizing question once" />
                {/* Named explicitly. All of this was always free and none of it
                    is being moved behind the paywall — saying so here is what
                    stops the new Pro figures reading as a takeaway. */}
                <FeatureItem text="Interview scorecard and a written review in both modes" />
                <FeatureItem text="Every conversation you've had, kept and re-readable" />
                <FeatureItem text="Leaderboard & badges" />
                <FeatureItem muted text="No retries on Free" cross />
                <FeatureItem muted text="No re-attempts or GD briefs" cross />
                <FeatureItem muted text="No worked case figures" cross />
              </ul>
              <button
                disabled
                className="w-full h-10 text-sm font-semibold rounded-md border border-border flex items-center justify-center text-muted-foreground bg-muted/40 cursor-default mt-auto"
              >
                {current === "free" ? "Your current plan" : "Included in your plan"}
              </button>
            </div>
          </div>

          {/* Lite */}
          <div className="ui-card flex flex-col h-full animate-slide-up" style={{ animationDelay: "120ms" }}>
            <div className="p-6 border-b border-border flex flex-col">
              <div className="flex items-center gap-2 mb-2">
                <Zap className="h-4 w-4 text-amber-500" />
                <h2 className="text-lg font-bold text-foreground tracking-tight">Lite</h2>
                {isCurrentPlan("lite") && <CurrentTag />}
              </div>
              <p className="text-xs text-muted-foreground">Practise beyond the daily pair.</p>
              <PriceBlock tier="lite" period={period} coupon={friend ? {code:"Friend invite",pct:20,tierScope:"any"} : coupon} />
            </div>
            <div className="p-6 flex-1 flex flex-col justify-between gap-8">
              <ul className="space-y-3">
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-foreground/70 mt-0.5 flex-shrink-0" />
                  <span className="text-sm font-semibold text-foreground leading-tight">Everything in Free</span>
                </li>
                <FeatureItem text="2 extra cases & guesstimates / day" />
                <FeatureItem text="Unlimited re-attempts" />
              <FeatureItem text="Guided Learning on every available case" />
                <FeatureItem text="GD Briefs unlocked" />
                <FeatureItem text="12 clarifying questions per case" />
                <FeatureItem muted text="No bookmarks or cheat-sheet" cross />
                <FeatureItem muted text="No worked case figures" cross />
              </ul>
              <button
                onClick={() => handleUpgrade("lite")}
                disabled={access === undefined || loading !== null || current === "pro" || isCurrentPlan("lite")}
                className="w-full h-10 text-sm font-semibold rounded-md border border-border flex items-center justify-center hover:bg-muted transition-colors disabled:opacity-50 mt-auto"
              >
                {current === "pro"
                  ? "Included in Pro"
                  : isCurrentPlan("lite")
                  ? "Current Plan"
                  : loading === "lite"
                  ? "Processing..."
                  : current === "lite"
                  ? `Switch to ${BILLING_PERIOD_LABELS[period]}`
                  : "Get Lite"}
              </button>
            </div>
          </div>

          {/* Pro */}
          <div className="ui-card flex flex-col h-full animate-slide-up relative border-primary shadow-[0_0_15px_rgba(200,16,46,0.1)]" style={{ animationDelay: "180ms" }}>
            <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2">
              <span className="bg-primary text-white text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full border border-primary-hover shadow-sm">
                Recommended
              </span>
            </div>
            <div className="p-6 border-b border-border flex flex-col bg-primary/[0.02]">
              <div className="flex items-center gap-2 mb-2">
                <Star className="h-4 w-4 text-primary" />
                <h2 className="text-lg font-bold text-foreground tracking-tight">Pro</h2>
                {isCurrentPlan("pro") && <CurrentTag />}
              </div>
              <p className="text-xs text-muted-foreground">Unlimited practice and scored prep.</p>
              <PriceBlock tier="pro" period={period} coupon={friend ? {code:"Friend invite",pct:20,tierScope:"any"} : coupon} />
            </div>
            <div className="p-6 flex-1 flex flex-col justify-between gap-8 bg-primary/[0.01]">
              <ul className="space-y-3">
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-primary mt-0.5 flex-shrink-0" />
                  <span className="text-sm font-semibold text-foreground leading-tight">Everything in Lite</span>
                </li>
                <FeatureItem text="Worked case figures — the profit bridge, the 2×2 and the driver tree behind every case you solve, drawn from its own numbers" />
                <FeatureItem text="CV Pointer Lab — strict-fit resume bullet writer (free)" />
                <FeatureItem text="Unlimited practice bank" />
                <FeatureItem text="20 clarifying questions per case & model Q&A" />
                <FeatureItem text="Bookmarks & personal cheat-sheet" />
                <FeatureItem text="Interviewer simulator" />
                {/* Voice is the only Pro feature a candidate cannot get by
                    reading harder, and it is what the locked button in the
                    solve composer sends them here for. Name it fully. */}
                {/* Hidden while VOICE_INTERVIEW_ENABLED is off. */}
                {VOICE_INTERVIEW_ENABLED && (
                  <FeatureItem text="Voice interview — speak the case aloud, hear the interviewer reply" />
                )}
                <FeatureItem text="Deck Vault — winning corporate case decks, unlocked" />
              </ul>
              <button
                onClick={() => handleUpgrade("pro")}
                disabled={access === undefined || loading !== null || isCurrentPlan("pro")}
                className="w-full bg-primary text-white hover:bg-primary-hover h-10 text-sm font-semibold rounded-md flex items-center justify-center transition-colors shadow-sm disabled:opacity-50 mt-auto"
              >
                {isCurrentPlan("pro")
                  ? "Current Plan"
                  : loading === "pro"
                  ? "Processing..."
                  : current === "pro"
                  ? `Switch to ${BILLING_PERIOD_LABELS[period]}`
                  : "Upgrade to Pro"}
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

function PriceBlock({
  tier,
  period,
  coupon,
}: {
  tier: "lite" | "pro";
  period: BillingPeriod;
  coupon?: AppliedCoupon | null;
}) {
  const applies = !!coupon && couponCoversTier(coupon.tierScope, tier);
  const finalInr = applies
    ? discountedPaise(tier, period, coupon!.pct) / 100
    : priceFor(tier, period);

  return (
    <div className="mt-6">
      <div className="flex items-baseline gap-1.5 flex-wrap">
        {applies && (
          <span className="font-mono text-base font-semibold tabular-nums text-muted-foreground/70 line-through">
            ₹{priceFor(tier, period).toLocaleString("en-IN")}
          </span>
        )}
        <span className={`font-mono text-3xl font-bold tabular-nums tracking-tight ${applies ? "text-primary" : "text-foreground"}`}>
          ₹{finalInr.toLocaleString('en-IN', {minimumFractionDigits: Number.isInteger(finalInr) ? 0 : 2})}
        </span>
        <span className="text-xs text-muted-foreground">{BILLING_PERIOD_SUFFIX[period]}</span>
      </div>
      {applies && (
        <p className="mt-1 text-[11px] font-semibold text-success">
          {coupon!.pct}% off applied with {coupon!.code}
        </p>
      )}
      {period !== "monthly" && !applies && (
        <p className="mt-1 text-[11px] text-muted-foreground">
          ≈ ₹{perMonthEquivalent(tier, period).toLocaleString("en-IN")}/mo · billed{" "}
          quarterly
        </p>
      )}
    </div>
  );
}

/** "Have a coupon?" box — validates via /api/coupons/validate and shows an applied chip. */
function CouponBox({
  coupon,
  onChange,
}: {
  coupon: AppliedCoupon | null;
  onChange: (c: AppliedCoupon | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);

  const apply = async () => {
    const trimmed = code.trim().toUpperCase();
    if (trimmed.length < 4) {
      toast.error("Enter your full coupon code.");
      return;
    }
    setChecking(true);
    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not validate the coupon");
      if (!data.valid) {
        toast.error(data.reason || "Invalid coupon code.");
        return;
      }
      onChange({ code: data.code, pct: data.pct, tierScope: data.tierScope });
      toast.success(`Coupon applied — ${data.pct}% off ${String(data.tierScope).toUpperCase()}!`);
      setOpen(false);
      setCode("");
    } catch (e) {
      toast.error(studentError(e, "Could not validate the coupon."));
    } finally {
      setChecking(false);
    }
  };

  if (coupon) {
    return (
      <div className="flex justify-center -mt-6">
        <span className="inline-flex items-center gap-2 rounded-full border border-success/40 bg-success/10 py-1.5 pl-3 pr-1.5 text-xs font-semibold text-success">
          <Ticket className="h-3.5 w-3.5" />
          {coupon.code} · {coupon.pct}% off {coupon.tierScope === "any" ? "" : coupon.tierScope.toUpperCase()}
          <button
            onClick={() => onChange(null)}
            aria-label="Remove coupon"
            className="flex h-5 w-5 items-center justify-center rounded-full transition-colors hover:bg-success/20"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      </div>
    );
  }

  return (
    <div className="flex justify-center -mt-6">
      {open ? (
        <div className="flex w-full max-w-sm items-center gap-2">
          <input
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            onKeyDown={(e) => e.key === "Enter" && !checking && apply()}
            placeholder="MECE-DECK-XXXXXX"
            maxLength={32}
            className="h-10 flex-1 rounded-md border border-border bg-background px-3 font-mono text-sm tracking-wider text-foreground outline-none placeholder:text-muted-foreground/50 focus:border-primary"
          />
          <button
            onClick={apply}
            disabled={checking}
            className="h-10 rounded-md bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-50"
          >
            {checking ? "Checking…" : "Apply"}
          </button>
        </div>
      ) : (
        <button
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-primary"
        >
          <Ticket className="h-3.5 w-3.5" />
          Have a coupon code?
        </button>
      )}
    </div>
  );
}

function CurrentTag() {
  return (
    <span className="ml-auto text-[10px] font-bold uppercase tracking-widest text-success bg-success/10 px-2 py-0.5 rounded-full">
      Current
    </span>
  );
}

function FeatureItem({ text, muted, cross }: { text: string; muted?: boolean; cross?: boolean }) {
  return (
    <li className="flex items-start gap-2.5">
      {cross ? (
        <Minus className="h-4 w-4 text-muted-foreground/40 mt-0.5 flex-shrink-0" />
      ) : (
        <Check className="h-4 w-4 text-success/70 mt-0.5 flex-shrink-0" />
      )}
      <span className={`text-sm leading-tight ${muted ? "text-muted-foreground/70" : "text-muted-foreground"}`}>{text}</span>
    </li>
  );
}
