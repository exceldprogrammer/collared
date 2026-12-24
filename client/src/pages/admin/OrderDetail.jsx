import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import * as api from '../../lib/adminApi.js';
import { useAdmin } from '../../lib/adminAuth.jsx';
import { formatNaira } from '../../lib/money.js';
import buttons from '../../components/Buttons.module.css';
import { AdminLayout, StatusPill, formatDate } from './AdminLayout.jsx';
import { useAdminLoader } from './useAdminLoader.js';
import styles from './admin.module.css';

export default function AdminOrderDetail() {
  const { id } = useParams();
  const { sessionEnded } = useAdmin();
  const { data: order, setData, error, loading } = useAdminLoader(() => api.getOrder(id), id);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState(null);

  async function run(question, action) {
    if (!window.confirm(question)) return;
    setBusy(true);
    setActionError(null);
    try {
      setData(await action(order.id));
    } catch (err) {
      if (err instanceof api.AuthError) sessionEnded();
      else setActionError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminLayout>
      <Link to="/admin/orders" className={styles.muted}>
        ← All orders
      </Link>
      {loading && <p className={styles.muted}>Loading…</p>}
      {error && <p className={styles.error}>{error.message}</p>}
      {order && (
        <>
          <div className={styles.headRow}>
            <h1 className={styles.title}>{order.customerName}</h1>
            <StatusPill status={order.status} />
          </div>
          <p className={styles.muted} style={{ margin: 0 }}>
            {order.reference}
          </p>

          {actionError && <p className={styles.error}>{actionError}</p>}
          {order.status === 'transfer_claimed' && (
            <p className={styles.success}>
              Look for {formatNaira(order.totalKobo)} from &quot;{order.customerName}&quot; in your
              account. If it came from a different name, contact them before you confirm it. Only
              deliver once you have seen the money.
            </p>
          )}
          {order.status === 'expired' && order.transferClaimedAt && (
            <p className={styles.error}>
              They say they paid, but the shirts had sold out by then. Check your account, then add
              stock and press &quot;Money received&quot;, or refund them.
            </p>
          )}
          {order.canConfirmPayment && (
            <div className={styles.choices}>
              <button
                type="button"
                className={order.transferClaimedAt ? buttons.primary : buttons.outline}
                disabled={busy}
                onClick={() =>
                  run(
                    `Have you seen ${formatNaira(order.totalKobo)} from ${order.customerName} in your account?`,
                    api.confirmPayment,
                  )
                }
              >
                Money received
              </button>
              {order.canRejectPayment && (
                <button
                  type="button"
                  className={buttons.outline}
                  disabled={busy}
                  onClick={() =>
                    run(
                      'Cancel this order and put the shirts back on sale? The customer is not told, so contact them yourself.',
                      api.rejectPayment,
                    )
                  }
                >
                  No money came
                </button>
              )}
            </div>
          )}
          {order.canMarkDelivered && (
            <div className={styles.choices}>
              {order.canMarkSent && (
                <button
                  type="button"
                  className={buttons.primary}
                  disabled={busy}
                  onClick={() =>
                    run(
                      `Has this order left for ${order.hostel}, room ${order.room}? We will email ${order.customerName} that it is on its way.`,
                      api.markSent,
                    )
                  }
                >
                  Mark as sent
                </button>
              )}
              <button
                type="button"
                className={order.canMarkSent ? buttons.outline : buttons.primary}
                disabled={busy}
                onClick={() => run(`Mark ${order.reference} as delivered?`, api.markDelivered)}
              >
                Mark as delivered
              </button>
            </div>
          )}

          <div className={styles.split}>
            <section className={styles.column}>
              <h2 className={styles.h2}>Deliver to</h2>
              <div className={styles.strip}>
                <div className={styles.row}>
                  <span>Hostel and room</span>
                  <strong>
                    {order.hostel}, room {order.room}
                  </strong>
                </div>
                <div className={styles.row}>
                  <span>Phone</span>
                  <a href={`tel:${order.phone}`}>{order.phone}</a>
                </div>
                <div className={styles.row}>
                  <span>Snapchat</span>
                  <span>{order.snapchat ?? 'Not given'}</span>
                </div>
                <div className={styles.row}>
                  <span>Email</span>
                  <span style={{ overflowWrap: 'anywhere' }}>{order.email}</span>
                </div>
              </div>

              <Link to={`/admin/customers/${order.id}`} className={styles.muted}>
                See all their orders
              </Link>

              <h2 className={styles.h2}>Items</h2>
              <div className={styles.strip}>
                {order.items.map((it) => (
                  <div key={`${it.name}-${it.size}`} className={styles.row}>
                    <span>
                      {it.name}, size {it.size} × {it.quantity}
                    </span>
                    <span>{formatNaira(it.unitPriceKobo * it.quantity)}</span>
                  </div>
                ))}
                <div className={styles.row}>
                  <span>Delivery</span>
                  <span>{formatNaira(order.deliveryKobo)}</span>
                </div>
                <div className={styles.row}>
                  <strong>Total</strong>
                  <strong>{formatNaira(order.totalKobo)}</strong>
                </div>
              </div>
            </section>
            <section className={styles.column}>
              <h2 className={styles.h2}>Timeline</h2>
              <div className={styles.strip}>
                <div className={styles.row}>
                  <span>Ordered</span>
                  <span>{formatDate(order.createdAt)}</span>
                </div>
                <div className={styles.row}>
                  <span>Says they paid</span>
                  <span>{formatDate(order.transferClaimedAt)}</span>
                </div>
                <div className={styles.row}>
                  <span>Payment confirmed</span>
                  <span>{formatDate(order.paidAt)}</span>
                </div>
                <div className={styles.row}>
                  <span>Sent</span>
                  <span>{formatDate(order.sentAt)}</span>
                </div>
                <div className={styles.row}>
                  <span>Delivered</span>
                  <span>{formatDate(order.deliveredAt)}</span>
                </div>
                {order.paystackTransactionId && (
                  <div className={styles.row}>
                    <span>Paystack transaction</span>
                    <span>{order.paystackTransactionId}</span>
                  </div>
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </AdminLayout>
  );
}
