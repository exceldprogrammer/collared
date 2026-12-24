import { Link } from 'react-router-dom';
import { formatNaira } from '../../lib/money.js';
import { StatusPill, formatDate } from './AdminLayout.jsx';
import styles from './admin.module.css';

// Orders as cards on phones and tablets, and as table rows on laptops.
export function OrderList({ orders }) {
  return (
    <>
      <div className={styles.orderHead} aria-hidden="true">
        <span>Customer</span>
        <span>Deliver to</span>
        <span>Ordered</span>
        <span>Status</span>
        <span>Total</span>
      </div>
      <ul className={styles.list}>
        {orders.map((o) => (
          <li key={o.id} className={styles.listItem}>
            <Link to={`/admin/orders/${o.id}`} className={`${styles.listLink} ${styles.orderLink}`}>
              <span className={`${styles.strong} ${styles.orderName}`}>{o.customerName}</span>
              <span className={`${styles.muted} ${styles.orderPlace}`}>
                {o.hostel}, room {o.room}
              </span>
              <span className={`${styles.muted} ${styles.orderWhen}`}>
                {formatDate(o.createdAt)} · {o.reference}
              </span>
              <span className={styles.orderStatus}>
                <StatusPill status={o.status} />
              </span>
              <span className={`${styles.strong} ${styles.orderTotal}`}>
                {formatNaira(o.totalKobo)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
