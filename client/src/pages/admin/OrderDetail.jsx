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

  async function deliver() {
    if (!window.confirm(`Mark ${order.reference} as delivered?`)) return;
    setBusy(true);
    setActionError(null);
    try {
      setData(await api.markDelivered(order.id));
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
          {order.canMarkDelivered && (
            <button type="button" className={buttons.primary} onClick={deliver} disabled={busy}>
              {busy ? 'Saving…' : 'Mark as delivered'}
            </button>
          )}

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
              <span>Email</span>
              <span style={{ overflowWrap: 'anywhere' }}>{order.email}</span>
            </div>
          </div>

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

          <h2 className={styles.h2}>Timeline</h2>
          <div className={styles.strip}>
            <div className={styles.row}>
              <span>Ordered</span>
              <span>{formatDate(order.createdAt)}</span>
            </div>
            <div className={styles.row}>
              <span>Paid</span>
              <span>{formatDate(order.paidAt)}</span>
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
        </>
      )}
    </AdminLayout>
  );
}
