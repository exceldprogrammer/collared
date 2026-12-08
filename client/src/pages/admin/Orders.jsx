import { Link, useSearchParams } from 'react-router-dom';
import { listOrders } from '../../lib/adminApi.js';
import { formatNaira } from '../../lib/money.js';
import { AdminLayout, StatusPill, STATUS_LABELS, formatDate } from './AdminLayout.jsx';
import { useAdminLoader } from './useAdminLoader.js';
import styles from './admin.module.css';

export default function AdminOrders() {
  const [params, setParams] = useSearchParams();
  const status = STATUS_LABELS[params.get('status')] ? params.get('status') : '';
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
  const { data, error, loading } = useAdminLoader(
    () => listOrders({ status, page }),
    `${status}|${page}`,
  );

  const go = (next) => {
    const p = new URLSearchParams();
    if (next.status) p.set('status', next.status);
    if (next.page > 1) p.set('page', String(next.page));
    setParams(p);
  };
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <AdminLayout>
      <h1 className={styles.title}>Orders</h1>
      <label className={styles.label}>
        Show
        <select
          className={styles.select}
          value={status}
          onChange={(e) => go({ status: e.target.value, page: 1 })}
        >
          <option value="">All orders</option>
          {Object.entries(STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>

      {loading && <p className={styles.muted}>Loading…</p>}
      {error && <p className={styles.error}>{error.message}</p>}
      {data && data.orders.length === 0 && <p className={styles.muted}>No orders here yet.</p>}
      {data && data.orders.length > 0 && (
        <ul className={styles.list}>
          {data.orders.map((o) => (
            <li key={o.id} className={styles.listItem}>
              <Link to={`/admin/orders/${o.id}`} className={styles.listLink}>
                <span className={styles.grow}>
                  <span className={styles.strong}>{o.customerName}</span>
                  <span className={styles.muted}>
                    {o.hostel}, room {o.room}
                  </span>
                  <span className={styles.muted}>
                    {formatDate(o.createdAt)} · {o.reference}
                  </span>
                </span>
                <span
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    alignItems: 'flex-end',
                  }}
                >
                  <span className={styles.strong}>{formatNaira(o.totalKobo)}</span>
                  <StatusPill status={o.status} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {data && pages > 1 && (
        <div className={styles.pager}>
          <button
            type="button"
            className={styles.iconButton}
            disabled={page <= 1}
            onClick={() => go({ status, page: page - 1 })}
          >
            Newer
          </button>
          <span className={styles.muted}>
            Page {page} of {pages}
          </span>
          <button
            type="button"
            className={styles.iconButton}
            disabled={page >= pages}
            onClick={() => go({ status, page: page + 1 })}
          >
            Older
          </button>
        </div>
      )}
    </AdminLayout>
  );
}
