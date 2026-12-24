import { useSearchParams } from 'react-router-dom';
import { listOrders } from '../../lib/adminApi.js';
import { AdminLayout, STATUS_LABELS } from './AdminLayout.jsx';
import { EmailCheck } from './EmailCheck.jsx';
import { OrderList } from './OrderList.jsx';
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
      <label className={`${styles.label} ${styles.filter}`}>
        Show
        <select
          className={styles.select}
          value={status}
          onChange={(e) => go({ status: e.target.value, page: 1 })}
        >
          <option value="">All orders</option>
          {Object.entries(STATUS_LABELS)
            .filter(([value]) => value !== 'sent')
            .map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
        </select>
      </label>

      {loading && <p className={styles.muted}>Loading…</p>}
      {error && <p className={styles.error}>{error.message}</p>}
      {data && data.orders.length === 0 && <p className={styles.muted}>No orders here yet.</p>}
      {data && data.orders.length > 0 && <OrderList orders={data.orders} />}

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

      <EmailCheck />
    </AdminLayout>
  );
}
