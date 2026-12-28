import { withIncident } from '@/lib/server-incidents';
import { createHmac, randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import Razorpay from 'razorpay';
import { createClient } from '@/lib/supabase/server';
import { adminPreviewMarket } from '@/lib/admin-preview';
import { demoMode, demoProof, isDemoAmount, validDigest } from '@/lib/usd-demo-server';

export const runtime = 'nodejs';
const lastOrder = new Map<string, number>();
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

// Separate from all entitlement writes. No tier, coupon or subscription user_id
// on demo orders, so even a delayed order.paid cannot grant a subscription.
async function servePOST(req: Request) {
  if (req.headers.get('origin') !== new URL(req.url).origin ||
      req.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return fail('Use the admin checkout page.', 403);
  }
  const db = createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user || user.is_anonymous) return fail('Sign in as an administrator.', 401);
  const { data: profile, error } = await db.from('users').select('is_admin').eq('id', user.id).single();
  if (error || profile?.is_admin !== true || adminPreviewMarket(profile)) {
    return fail('An administrator outside preview mode is required.', 403);
  }
  const mode = demoMode();
  if (!mode) return fail('USD demo is not configured.', 503);
  const body = await req.json().catch(() => null);
  if (!body || body.mode !== mode) return fail('Mode changed. Reload this page.', 409);
  const key_id = process.env.RAZORPAY_KEY_ID!;
  const key_secret = process.env.RAZORPAY_KEY_SECRET!;
  try {
    const gateway = new Razorpay({ key_id, key_secret });
    if (body.action === 'create') {
      if (body.confirm !== true || Object.keys(body).some(k => !['action','mode','confirm'].includes(k))) {
        return fail('Confirm the fixed USD 1.00 payment.', 400);
      }
      const now = Date.now();
      if (now - (lastOrder.get(user.id) ?? 0) < 10000) return fail('Wait a few seconds before retrying.', 429);
      lastOrder.set(user.id, now);
      const order = await gateway.orders.create({
        amount: 100, currency: 'USD', receipt: 'demo_' + randomUUID().replaceAll('-', ''),
        notes: { product: 'usd_demo', demo_admin_id: user.id },
      });
      if (!isDemoAmount(order) || !order.id) return fail('Unexpected order. Checkout stopped.', 502);
      return NextResponse.json({
        id: order.id, amount: 100, currency: 'USD', key_id, mode,
        proof: demoProof(key_secret, user.id, order.id),
      });
    }

    const { orderId, paymentId, signature, proof } = body;
    if (body.action !== 'verify' || typeof orderId !== 'string' || !/^order_[A-Za-z0-9]{1,64}$/.test(orderId) ||
        typeof paymentId !== 'string' || !/^pay_[A-Za-z0-9]{1,64}$/.test(paymentId) ||
        !validDigest(proof, demoProof(key_secret, user.id, orderId))) return fail('Invalid demo order.', 400);

    // orderId is bound to the authenticated admin at creation, independent
    // of the order ID returned by the checkout callback.
    const expected = createHmac('sha256', key_secret).update(orderId + '|' + paymentId).digest('hex');
    if (!validDigest(signature, expected)) return fail('Signature check failed.', 400);
    const [order, payment] = await Promise.all([
      gateway.orders.fetch(orderId), gateway.payments.fetch(paymentId),
    ]);
    if (order.id !== orderId || order.notes?.product !== 'usd_demo' ||
        order.notes?.demo_admin_id !== user.id || !isDemoAmount(order) ||
        payment.id !== paymentId || payment.order_id !== orderId || !isDemoAmount(payment)) {
      return fail('Payment details do not match this demo.', 409);
    }
    if (payment.status !== 'captured' || order.status !== 'paid' || Number(payment.amount_refunded || 0) > 0) {
      return fail('Capture not confirmed. Check the Razorpay dashboard before paying again.', 409);
    }
    return NextResponse.json({ verified: true, mode, paymentId, international: payment.international ?? null });
  } catch {
    return fail(body.action === 'create'
      ? 'USD order unavailable. Check Razorpay keys and international card activation.'
      : 'Could not confirm the payment. Check Razorpay before retrying.', 502);
  }
}

export const POST = withIncident('/api/razorpay/usd-demo', 'POST', servePOST);
