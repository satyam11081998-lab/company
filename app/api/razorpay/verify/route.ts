import { friendExpected } from '@/lib/friend-pricing';
import { withIncident, atFailure, reportServerIncident } from '@/lib/server-incidents';
import { NextResponse } from 'next/server';
import crypto from 'crypto';
import Razorpay from 'razorpay';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { periodDays, isBillingPeriod, discountedPaise, listMinor, BILLING_PERIOD_LABELS } from '@/lib/tier';
import {
  orderCurrency,
  violatesDomesticWall,
  refundDomesticWallViolation,
  DOMESTIC_WALL_MESSAGE,
} from '@/lib/payments-region';
import { sendUpgradeReceipt } from '@/lib/email/send';
import { notifyAdmin } from '@/lib/telegram';
import { issueInvoiceForPayment } from '@/lib/legal/issue-invoice';
import type { InvoiceDocument } from '@/lib/legal/invoice';
import { DECK_SINGLE_PRICE_INR, DECK_VAULT_PRICE_INR } from '@/lib/deck-access';
import { realtimePack } from '@/lib/realtime-packs';
import {
  loadCoupon,
  couponHonouredAtPayment,
  redeemCoupon,
  type CouponRow,
} from '@/lib/coupons';

// SECURITY (2026-08-22): in PRODUCTION, refuse to honour a payment made against
// TEST-MODE Razorpay keys. A test-mode checkout produces a genuinely valid
// signature (signed with the test secret) and would otherwise pass every check
// below and grant real Pro for a free test card — money that never appears in
// the Live dashboard. Fail closed: if prod is misconfigured onto test keys,
// upgrades stop working (loudly) instead of being given away silently.
function testKeysInProduction(): boolean {
  const isProd =
    process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production';
  const keyId = process.env.RAZORPAY_KEY_ID || '';
  return isProd && keyId.startsWith('rzp_test');
}

async function servePOST(req: Request) {
  try {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // GUEST MODE (0045) — see /api/razorpay/order. Both doors must be shut:
    // /order and /verify are independently reachable, and C7's money rule is
    // enforced across all four coupon call sites, not just the first one.
    if (user.is_anonymous) {
      return NextResponse.json(
        { error: 'Create an account before purchasing — your practice will carry over.' },
        { status: 403 },
      );
    }

    if (testKeysInProduction()) {
      console.error('[verify] BLOCKED: RAZORPAY_KEY_ID is a rzp_test key in a production deploy.');
      return atFailure(NextResponse.json(
        { error: 'Payments are temporarily unavailable. Please try again later.' },
        { status: 503 },
      ), 62);
    }

    const body = await req.json();
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, tier } = body;

    // `tier` is required only for subscription purchases; Deck Vault purchases
    // ('deck'/'vault') carry no tier and are identified by the order's server-set
    // notes after the signature is verified below.
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return NextResponse.json({ error: 'Missing required parameters' }, { status: 400 });
    }

    const secret = process.env.RAZORPAY_KEY_SECRET!;
    const bodyText = razorpay_order_id + '|' + razorpay_payment_id;

    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(bodyText.toString())
      .digest('hex');

    const expectedBuffer = Buffer.from(expectedSignature, 'hex');
    const signatureBuffer = Buffer.from(razorpay_signature, 'hex');

    if (expectedBuffer.length === signatureBuffer.length && crypto.timingSafeEqual(expectedBuffer, signatureBuffer)) {
      // The signature proves a payment happened but NOT which plan was paid for.
      // Re-fetch the order and validate the amount against the claimed tier.
      const instance = new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID!,
        key_secret: process.env.RAZORPAY_KEY_SECRET!,
      });
      let order: any;
      try {
        order = await instance.orders.fetch(razorpay_order_id);
      } catch {
        return NextResponse.json({ error: 'Could not verify order with Razorpay' }, { status: 400 });
      }
      // ── Deck Vault purchases (₹99 single deck / ₹499 whole vault) ─────────
      // The product is read from the ORDER's server-set notes, never the client,
      // so it cannot be spoofed. Same money rigor as the tier path: confirm the
      // payment is real + captured + the exact expected amount before granting.
      const product = typeof order?.notes?.product === 'string' ? order.notes.product : null;
      if (order?.id !== razorpay_order_id || order?.notes?.user_id !== user.id ||
          (product !== null && !['deck', 'vault', 'rt_pack'].includes(product))) {
        return NextResponse.json({ error: 'Order is not valid for this account.' }, { status: 403 });
      }
      if (product === 'deck' || product === 'vault') {
        const expectedPaise = (product === 'vault' ? DECK_VAULT_PRICE_INR : DECK_SINGLE_PRICE_INR) * 100;
        if (Number(order.amount) !== expectedPaise) {
          return NextResponse.json({ error: 'Paid amount does not match the item' }, { status: 400 });
        }
        let dpay: any;
        try {
          dpay = await instance.payments.fetch(razorpay_payment_id);
        } catch {
          return NextResponse.json({ error: 'Payment could not be verified with Razorpay' }, { status: 400 });
        }
        if (!dpay || dpay.order_id !== razorpay_order_id) {
          return NextResponse.json({ error: 'Payment does not belong to this order' }, { status: 400 });
        }
        if (dpay.status !== 'captured') {
          return NextResponse.json({ error: 'Payment has not been captured' }, { status: 400 });
        }
        if (Number(dpay.amount) !== expectedPaise) {
          return NextResponse.json({ error: 'Captured amount does not match the item' }, { status: 400 });
        }
        // Region wall — rupee products need a domestic instrument (see lib/payments-region.ts).
        if (violatesDomesticWall(orderCurrency(order) ?? 'INR', dpay)) {
          await refundDomesticWallViolation(instance, {
            paymentId: razorpay_payment_id, orderId: razorpay_order_id, userId: user.id,
            email: user.email, source: 'verify', amountMinor: Number(dpay.amount),
          });
          return NextResponse.json({ error: DOMESTIC_WALL_MESSAGE }, { status: 403 });
        }

        const db = createServiceClient();
        if (product === 'vault') {
          const { data: existing } = await db
            .from('skeleton_access').select('user_id').eq('razorpay_payment_id', razorpay_payment_id).maybeSingle();
          if (existing) return NextResponse.json({ success: true, alreadyProcessed: true });
          const { error } = await db.from('skeleton_access').upsert(
            { user_id: user.id, razorpay_order_id, razorpay_payment_id, amount_paise: expectedPaise },
            { onConflict: 'user_id' },
          );
          if (error) {
            console.error('[verify] vault grant failed:', error);
            return atFailure(NextResponse.json({ error: 'Database update failed' }, { status: 500 }), 151, error);
          }
          return NextResponse.json({ success: true, product: 'vault' });
        }
        // single deck
        const skeletonId = typeof order?.notes?.skeleton_id === 'string' ? order.notes.skeleton_id : '';
        if (!skeletonId) {
          return NextResponse.json({ error: 'Deck missing from order' }, { status: 400 });
        }
        const { data: existing } = await db
          .from('deck_purchases').select('id').eq('razorpay_payment_id', razorpay_payment_id).maybeSingle();
        if (existing) return NextResponse.json({ success: true, alreadyProcessed: true });
        const { error } = await db.from('deck_purchases').insert({
          user_id: user.id,
          skeleton_id: skeletonId,
          razorpay_order_id,
          razorpay_payment_id,
          amount_paise: expectedPaise,
        });
        // 23505 = already owned (unique user_id+skeleton_id or payment_id) → idempotent success.
        if (error && (error as { code?: string }).code !== '23505') {
          console.error('[verify] deck grant failed:', error);
          return atFailure(NextResponse.json({ error: 'Database update failed' }, { status: 500 }), 173, error);
        }
        return NextResponse.json({ success: true, product: 'deck' });
      }

      // ── Real-time minute packs ───────────────────────────────────────────
      // Same money rigor as decks: verify captured + exact amount, then credit
      // the never-expiring purchased balance. The realtime_purchases ledger's
      // unique payment_id makes crediting idempotent (verify + webhook safe).
      if (product === 'rt_pack') {
        const pk = realtimePack(typeof order?.notes?.pack === 'string' ? order.notes.pack : '');
        const minutes = Number(order?.notes?.rt_minutes || 0);
        if (!pk || !minutes) {
          return NextResponse.json({ error: 'Unknown minutes pack' }, { status: 400 });
        }
        const expectedPaise = pk.priceInr * 100;
        if (Number(order.amount) !== expectedPaise) {
          return NextResponse.json({ error: 'Paid amount does not match the pack' }, { status: 400 });
        }
        let dpay: any;
        try {
          dpay = await instance.payments.fetch(razorpay_payment_id);
        } catch {
          return NextResponse.json({ error: 'Payment could not be verified with Razorpay' }, { status: 400 });
        }
        if (!dpay || dpay.order_id !== razorpay_order_id) {
          return NextResponse.json({ error: 'Payment does not belong to this order' }, { status: 400 });
        }
        if (dpay.status !== 'captured') {
          return NextResponse.json({ error: 'Payment has not been captured' }, { status: 400 });
        }
        if (Number(dpay.amount) !== expectedPaise) {
          return NextResponse.json({ error: 'Captured amount does not match the pack' }, { status: 400 });
        }
        if (violatesDomesticWall(orderCurrency(order) ?? 'INR', dpay)) {
          await refundDomesticWallViolation(instance, {
            paymentId: razorpay_payment_id, orderId: razorpay_order_id, userId: user.id,
            email: user.email, source: 'verify', amountMinor: Number(dpay.amount),
          });
          return NextResponse.json({ error: DOMESTIC_WALL_MESSAGE }, { status: 403 });
        }

        const db = createServiceClient();
        // Ledger-first: the unique payment_id guards against double-credit. If it
        // is a duplicate (retry / webhook race), the minutes are already granted.
        const { error: ledgerErr } = await db.from('realtime_purchases').insert({
          razorpay_payment_id, user_id: user.id, minutes, amount_paise: expectedPaise,
        });
        if (ledgerErr) {
          if ((ledgerErr as { code?: string }).code === '23505') {
            return NextResponse.json({ success: true, alreadyProcessed: true });
          }
          console.error('[verify] rt_pack ledger failed:', ledgerErr);
          return atFailure(NextResponse.json({ error: 'Database update failed' }, { status: 500 }), 226, ledgerErr);
        }
        const { data: bal } = await db.from('realtime_credits')
          .select('purchased_remaining, included_remaining, included_period_start')
          .eq('user_id', user.id).maybeSingle();
        const { error: creditErr } = await db.from('realtime_credits').upsert({
          user_id: user.id,
          purchased_remaining: Number(bal?.purchased_remaining || 0) + minutes,
          included_remaining: Number(bal?.included_remaining || 0),
          included_period_start: bal?.included_period_start || new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id' });
        if (creditErr) {
          console.error('[verify] rt_pack credit failed:', creditErr);
          return atFailure(NextResponse.json({ error: 'Database update failed' }, { status: 500 }), 240, creditErr);
        }
        return NextResponse.json({ success: true, product: 'rt_pack', minutes });
      }

      // ── Subscription (Lite / Pro) ────────────────────────────────────────
      if (tier !== 'lite' && tier !== 'pro') {
        return NextResponse.json({ error: 'Invalid tier' }, { status: 400 });
      }

      // Period is taken from the order's server-set notes, never from the client,
      // so the access window can't be inflated by tampering with the verify body.
      const period = isBillingPeriod(order?.notes?.period) ? order.notes.period : 'monthly';

      // Coupon-aware expected amount. notes.coupon is server-set at order
      // creation; here we re-load the coupon row (DB is the source of truth for
      // the %) and only honor it if it belongs to THIS user and is still live —
      // or was already redeemed by THIS payment (idempotent retry). Expiry is
      // deliberately gated at order time, not here: the user already paid the
      // discounted amount in good faith.
      const couponCode = typeof order?.notes?.coupon === 'string' ? order.notes.coupon : '';
      let couponRow: CouponRow | null = null;
      // The ORDER's currency, as Razorpay recorded it — server truth, set by
      // /order from the account or an explicit international plan.
      const currency = orderCurrency(order);
      if (!currency) {
        return NextResponse.json({ error: 'Unsupported order currency' }, { status: 400 });
      }
      const listPaise = listMinor(tier, period, currency);
      let expectedPaise = friendExpected(listPaise, currency, order.notes.friend_offer, couponCode);
      if (expectedPaise < 0 || (couponCode && currency !== 'INR')) {
        // /order never attaches a coupon to a non-INR order; one here was not made by us.
        return NextResponse.json({ error: 'The coupon on this order is not valid' }, { status: 400 });
      }
      if (couponCode) {
        couponRow = await loadCoupon(createServiceClient(), couponCode);
        const ok = couponHonouredAtPayment(couponRow, user.id, razorpay_payment_id);
        if (!ok) {
          return NextResponse.json({ error: 'The coupon on this order is not valid' }, { status: 400 });
        }
        expectedPaise = discountedPaise(tier, period, couponRow!.discount_pct);
      }
      if (Number(order.amount) !== expectedPaise) {
        return NextResponse.json({ error: 'Paid amount does not match the selected plan' }, { status: 400 });
      }
      if (order.notes.tier !== tier) {
        return NextResponse.json({ error: 'Plan mismatch' }, { status: 400 });
      }

      // SECURITY (2026-08-22): confirm the PAYMENT is real and captured.
      // The signature check only proves that whoever produced `signature` holds
      // the key secret — it does NOT prove a payment was actually made or that
      // `razorpay_payment_id` even exists. Fetch the payment from Razorpay and
      // assert it is CAPTURED, belongs to THIS order, and settled the expected
      // amount. A fabricated/forged payment id (e.g. from a leaked secret) does
      // not exist at Razorpay and 404s here; an authorized-but-uncaptured or
      // failed payment is rejected too.
      let payment: any;
      try {
        payment = await instance.payments.fetch(razorpay_payment_id);
      } catch {
        return NextResponse.json({ error: 'Payment could not be verified with Razorpay' }, { status: 400 });
      }
      if (!payment || payment.id !== razorpay_payment_id || payment.order_id !== razorpay_order_id) {
        return NextResponse.json({ error: 'Payment does not belong to this order' }, { status: 400 });
      }
      if (payment.status !== 'captured') {
        return NextResponse.json({ error: 'Payment has not been captured' }, { status: 400 });
      }
      if (Number(payment.amount) !== expectedPaise) {
        return NextResponse.json({ error: 'Captured amount does not match the selected plan' }, { status: 400 });
      }
      if (orderCurrency(payment) !== currency) {
        return NextResponse.json({ error: 'Captured currency does not match the order' }, { status: 400 });
      }

      // REGION WALL (2026-09-25). India pricing is honoured only for a domestic
      // instrument. Checked BEFORE the replay guard so a retried /verify for a
      // refused payment is refused again rather than reported as "already
      // processed" (which the client renders as a successful upgrade).
      if (violatesDomesticWall(currency, payment)) {
        await refundDomesticWallViolation(instance, {
          paymentId: razorpay_payment_id, orderId: razorpay_order_id, userId: user.id,
          email: user.email, source: 'verify', amountMinor: Number(payment.amount),
        });
        return NextResponse.json({ error: DOMESTIC_WALL_MESSAGE }, { status: 403 });
      }

      // Privileged writes MUST run as the service role. Migration 0006's
      // trg_guard_user_cols silently reverts subscription_tier/dates/points for
      // any non-service-role caller (and `payments` has no insert policy), so the
      // session client above would "succeed" without changing the tier. The
      // session client is only used to identify the paying user.
      const db = createServiceClient();

      // Replay guard — never process the same payment twice.
      const { data: existingPay } = await db
        .from('payments').select('id').eq('razorpay_payment_id', razorpay_payment_id).maybeSingle();
      if (existingPay) {
        return NextResponse.json({ success: true, alreadyProcessed: true });
      }

      const now = new Date();
      const expiresAt = new Date(now.getTime() + periodDays(period) * 24 * 60 * 60 * 1000);

      // Update user tier + subscription dates. `.select()` so a silently
      // blocked write (RLS / guard trigger / missing service key) surfaces as
      // zero rows updated and returns an error — never a false success.
      const { data: updatedRows, error: updateError } = await db
        .from('users')
        .update({
          subscription_tier: tier,
          subscription_started_at: now.toISOString(),
          subscription_expires_at: expiresAt.toISOString(),
        })
        .eq('id', user.id)
        .select('id, name, email');

      if (updateError || !updatedRows || updatedRows.length === 0) {
        console.error("Failed to update user tier in DB:", updateError);
        return atFailure(NextResponse.json({ error: 'Database update failed' }, { status: 500 }), 360, updateError);
      }

      // Insert payment record for audit trail (use the actual paid amount).
      const amountPaise = Number(order.amount);
      const { error: paymentError } = await db
        .from('payments')
        .insert({
          user_id: user.id,
          razorpay_order_id,
          razorpay_payment_id,
          razorpay_signature,
          tier,
          amount_paise: amountPaise, // minor units of `currency`
          currency,
          status: 'paid',
          paid_at: now.toISOString(),
        });

      if (paymentError) {
        // Non-blocking: tier is already updated, log the payment insert failure
        if (paymentError.code !== '23505') await reportServerIncident('/api/razorpay/verify','POST','partial','Payment ledger write after activation',paymentError,undefined,{order:razorpay_order_id,payment:razorpay_payment_id});
      }

      // Burn the coupon and write the commission ledger exactly once. The
      // ledger's UNIQUE(razorpay_payment_id) makes this race-safe against the
      // webhook, so an influencer can never be credited twice for one sale.
      if (couponRow) {
        await redeemCoupon(db, couponRow, {
          userId: user.id,
          tier,
          period,
          listPricePaise: listPaise,
          paidPaise: amountPaise,
          razorpayOrderId: razorpay_order_id,
          razorpayPaymentId: razorpay_payment_id,
        });
      }

      const recipientRow = updatedRows[0] as { name?: string | null; email?: string | null };
      const tierLabel = tier === 'pro' ? 'Pro' : 'Lite';
      const periodLabel = BILLING_PERIOD_LABELS[isBillingPeriod(period) ? period : 'monthly'];

      // Statutory invoice: Companies Act s.12(3)(c) identifiers plus, once the
      // company is GST-registered, the CGST Rule 46 particulars. The number is
      // allocated here — after the payment is known good — so the series stays
      // consecutive and abandoned checkouts burn no numbers.
      // Non-blocking by design: if it cannot be issued the customer still gets
      // access and a plain payment confirmation, and the alert says what to fix.
      let invoice: InvoiceDocument | null = null;
      try {
        const issued = await issueInvoiceForPayment(db, {
          razorpayPaymentId: razorpay_payment_id,
          grossMinor: amountPaise,
          currency,
          paidAt: now,
          recipient: {
            name: recipientRow?.name ?? null,
            email: recipientRow?.email ?? user.email ?? null,
            // Not collected at checkout yet. Harmless while unregistered; the
            // Rule 46 proviso for online services makes it mandatory from the
            // day of GST registration. See migration 0082, note 2.
            stateCode: null,
            gstin: null,
            countryOfDestination: null,
          },
          description: `MECE ${tierLabel} subscription — ${periodLabel}`,
        });
        if (issued.issued) {
          invoice = issued.document;
        } else {
          console.warn('[verify] no invoice issued:', issued.reason);
          await notifyAdmin(`⚠️ MECE: no invoice issued for payment ${razorpay_payment_id} — ${issued.reason}`);
        }
      } catch (e) {
        await reportServerIncident('/api/razorpay/verify','POST','partial','Issue invoice',e,undefined,{payment:razorpay_payment_id});
      }

      // Branded upgrade receipt (transactional, via Google Workspace SMTP).
      // Non-blocking: an email failure must never fail a paid upgrade. Runs only
      // on first processing (the replay guard returned above for repeats), so the
      // webhook backstop won't double-send.
      try {
        const target = recipientRow?.email || user.email || '';
        const res = await sendUpgradeReceipt(target, {
          name: recipientRow?.name ?? null,
          tierLabel,
          periodLabel,
          amountInr: currency === 'INR' ? Math.round(Number(order.amount) / 100) : Number(order.amount) / 100,
          expiresAt: expiresAt.toISOString(),
          ...(currency !== 'INR' ? { currency } : {}),
          invoice,
        });
        // Visibility: a paying customer with no receipt is a silent failure —
        // surface it on Telegram so it can be fixed (usually missing/incorrect
        // GMAIL_USER / GMAIL_APP_PASSWORD in the environment).
        if (!res.sent) {
          await notifyAdmin(
            `⚠️ MECE: upgrade receipt NOT sent to ${target || '(no email)'} — ${res.skipped ? 'email transport not configured (set GMAIL_USER / GMAIL_APP_PASSWORD)' : res.error || 'send failed'}. User ${user.id} IS on ${tier} but received no confirmation email.`,
          );
        }
      } catch (e) {
        await reportServerIncident('/api/razorpay/verify','POST','partial','Send receipt',e,undefined,{payment:razorpay_payment_id});
        await notifyAdmin(`⚠️ MECE: upgrade receipt threw for user ${user.id} (${tier}). Check email transport.`);
      }

      return NextResponse.json({ success: true });
    } else {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
    }
  } catch (err: any) {
    console.error("Razorpay Verify Signature Error:", err);
    return atFailure(NextResponse.json(
      { error: 'Failed to verify payment' },
      { status: 500 }
    ), 472, err);
  }
}

export const POST = withIncident('/api/razorpay/verify', 'POST', servePOST);
