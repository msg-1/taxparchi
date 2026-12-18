import { useEffect, useState } from 'react';
import { api, formatMoney, loadRazorpay } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Alert, useAction } from '../ui.jsx';

const PRICE = Number(import.meta.env.VITE_PRO_PRICE_PAISE || 49900);

function Plan() {
  const { user, setUser } = useAuth();
  const { busy, error, setError, run } = useAction();
  const pro = user.plan === 'pro';
  const until = user.proUntil ? new Date(user.proUntil) : null;
  const renewable = !pro || (until && until - Date.now() < 30 * 86400000);

  const upgrade = () => run(async () => {
    const [Razorpay, order] = await Promise.all([loadRazorpay(), api('/billing/order', { method: 'POST' })]);
    await new Promise((resolve) => {
      const checkout = new Razorpay({
        key: order.keyId, amount: order.amount, currency: order.currency, order_id: order.orderId, name: order.name,
        description: 'TaxParchi Filing Pack', prefill: order.prefill,
        handler: async (response) => {
          try {
            setUser((await api('/billing/verify', { method: 'POST', body: response })).user);
          } catch (err) {
            setError(`${err.message}. If you were charged, Pro will activate within a minute.`);
          }
          resolve();
        },
        modal: { ondismiss: resolve },
      });
      checkout.on('payment.failed', (r) => setError(r.error?.description || 'Payment failed'));
      checkout.open();
    });
  });

  return (
    <div className="card stack-sm">
      <h2>Your plan</h2>
      <p>Current plan: <strong className={`badge ${pro ? 'ok' : ''}`}>{pro ? 'Filing Pack' : 'Free'}</strong>
        {pro && until && <span className="muted"> · valid until {until.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</span>}</p>
      <div className="grid-2">
        <div className="plan-card"><h3>Free</h3><p className="price">₹0</p><ul><li>Your tax under both regimes</li><li>Your form and document checklist</li><li>The question assistant</li><li>One question to a Chartered Accountant</li></ul></div>
        <div className="plan-card featured"><h3>Filing Pack</h3><p className="price">{formatMoney(PRICE)}<small> a year</small></p>
          <ul><li>Screen-by-screen filing guide with your numbers</li><li>Unlimited questions to a Chartered Accountant</li><li>Everything in Free</li></ul>
          {renewable && (
            <button type="button" className="btn" onClick={upgrade} disabled={busy || !user.emailVerified}>
              {busy ? 'Opening checkout…' : pro ? 'Renew for a year' : 'Get the Filing Pack'}
            </button>
          )}
          {!user.emailVerified && <p className="small muted">Verify your email first. Check your inbox for the link.</p>}
        </div>
      </div>
      <Alert>{error}</Alert>
    </div>
  );
}

export default function Billing() {
  const [payments, setPayments] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api('/billing/payments').then((d) => setPayments(d.payments)).catch((e) => setError(e.message)); }, []);

  return (
    <div className="stack">
      <h1>Billing</h1>
      <Plan />
      <div className="card">
        <h2>Payment history</h2>
        <Alert>{error}</Alert>
        {payments?.length === 0 && <p className="muted">No payments yet.</p>}
        {payments?.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Amount</th><th>Status</th><th>Payment ID</th></tr></thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td>{new Date(p.paidAt || p.createdAt).toLocaleDateString('en-IN')}</td>
                    <td>{formatMoney(p.amount, p.currency)}</td>
                    <td><span className={`badge ${p.status === 'paid' ? 'ok' : 'bad'}`}>{p.status}</span></td>
                    <td><code>{p.paymentId || '—'}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
