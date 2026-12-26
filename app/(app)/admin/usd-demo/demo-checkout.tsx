'use client';

import Script from 'next/script';
import { useState } from 'react';
import { CreditCard, ShieldCheck } from 'lucide-react';

type Mode = 'live' | 'test';
type Callback = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type Attempt = { orderId: string; proof: string; paymentId: string; signature: string };

async function post(body: object) {
  const res = await fetch('/api/razorpay/usd-demo', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const result = await res.json();
  if (!res.ok) throw new Error(result.error || 'Request failed.');
  return result;
}

export default function DemoCheckout({ mode }: { mode: Mode | null }) {
  const [ready, setReady] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [receipt, setReceipt] = useState('');
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [orderId, setOrderId] = useState('');
  const live = mode === 'live';

  async function verify(a: Attempt) {
    setBusy(true);
    setMessage('Checking capture with Razorpay...');
    try {
      const data = await post({ action: 'verify', mode, ...a });
      if (!data.verified || data.paymentId !== a.paymentId || data.mode !== mode) throw new Error('Unconfirmed payment.');
      const source = data.international === true ? 'International instrument' :
        data.international === false ? 'Domestic instrument' : 'Instrument origin unavailable';
      setReceipt(`${live ? 'Live' : 'Test'} payment captured. ${source}. ID ${data.paymentId}`);
      setMessage('');
    } catch (err) {
      setMessage((err instanceof Error ? err.message : 'Verification failed.') + ' Recheck this payment without paying again.');
    } finally {
      setBusy(false);
    }
  }

  async function pay() {
    if (!ready || busy || !confirmed || !mode || attempt || receipt) return;
    setBusy(true);
    setMessage('');
    try {
      const order = await post({ action: 'create', mode, confirm: true });
      if (order.currency !== 'USD' || order.amount !== 100 || order.mode !== mode ||
          !order.key_id?.startsWith('rzp_' + mode + '_') || !order.id || !order.proof) {
        throw new Error('Unexpected order. Checkout stopped.');
      }
      setOrderId(order.id);
      let submitted = false;
      const checkout = new window.Razorpay({
        key: order.key_id, order_id: order.id, amount: order.amount, currency: order.currency,
        name: 'MECE', description: 'One-time USD payment check',
        theme: { color: '#1928ad' },
        modal: { ondismiss: () => {
          if (!submitted) { setBusy(false); setConfirmed(false); setMessage('Checkout closed. Check Razorpay if your card was debited.'); }
        } },
        handler: (response: Callback) => {
          submitted = true;
          const a = { orderId: order.id, proof: order.proof, paymentId: response.razorpay_payment_id,
            signature: response.razorpay_signature };
          setAttempt(a);
          if (response.razorpay_order_id !== order.id) {
            setBusy(false);
            setMessage('Unexpected order ID. Check Razorpay before retrying.');
            return;
          }
          void verify(a);
        },
      });
      checkout.on('payment.failed', () => setMessage('Payment failed. Review the details in Razorpay.'));
      checkout.open();
    } catch (err) {
      setBusy(false);
      setMessage(err instanceof Error ? err.message : 'Unable to open checkout.');
    }
  }

  return (
    <section className="mx-auto max-w-lg overflow-hidden rounded-2xl border bg-card shadow-sm">
      {mode && <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive"
        onReady={() => setReady(!!window.Razorpay)} onError={() => setMessage('Razorpay could not load. Refresh this page.')} />}
      <header className="flex items-center justify-between border-b px-6 py-5">
        <h1 className="flex items-center gap-2 text-base font-semibold"><CreditCard size={19} /> USD checkout check</h1>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${live ? 'bg-amber-100 text-amber-900' : 'bg-muted'}`}>
          {live ? 'Live payment' : mode ? 'Test mode' : 'Unavailable'}
        </span>
      </header>
      <div className="space-y-5 p-6">
        <div className="flex items-baseline gap-2"><strong className="text-4xl tracking-tight">$1.00</strong><span className="text-muted-foreground">USD</span></div>
        <p className="text-sm text-muted-foreground">One Razorpay payment. No plan, renewal or automatic refund. Use a foreign-issued card to check international acceptance.</p>
        {!mode ? <p role="status">Check the server keys and the USD demo setting. Production requires live keys.</p> :
          receipt ? <p role="status" className="flex gap-2 break-all rounded-lg bg-emerald-50 p-4 text-sm text-emerald-900"><ShieldCheck className="shrink-0" />{receipt}</p> :
          <>
            {!attempt && <label className="flex items-start gap-3 text-sm">
              <input className="mt-1" type="checkbox" checked={confirmed} disabled={busy}
                onChange={e => setConfirmed(e.target.checked)} />
              {live ? 'I understand this will charge a real US dollar.' : 'I understand this uses Razorpay test mode and moves no money.'}
            </label>}
            <button type="button" disabled={busy || (!attempt && (!ready || !confirmed))}
              className="w-full rounded-lg bg-[#1928ad] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
              onClick={() => attempt ? verify(attempt) : pay()}>
              {busy ? 'Checking payment...' : attempt ? 'Recheck payment' : !ready ? 'Loading Razorpay...' : live ? 'Pay $1.00 USD' : 'Test $1.00 USD'}
            </button>
          </>}
        {message && <p className="text-sm" role="status">{message}</p>}
        {orderId && <p className="break-all border-t pt-4 font-mono text-xs text-muted-foreground">{orderId}</p>}
      </div>
    </section>
  );
}
