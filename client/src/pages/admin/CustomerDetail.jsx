import { Link, useParams } from 'react-router-dom';
import { getCustomer } from '../../lib/adminApi.js';
import { contactText } from '../../lib/orderMessages.js';
import { formatNaira } from '../../lib/money.js';
import { AdminLayout } from './AdminLayout.jsx';
import { OrderList } from './OrderList.jsx';
import { orderCount } from './Customers.jsx';
import { useAdminLoader } from './useAdminLoader.js';
import styles from './admin.module.css';

export default function AdminCustomerDetail() {
  const { id } = useParams();
  const { data: c, error, loading } = useAdminLoader(() => getCustomer(id), id);

  return (
    <AdminLayout>
      <Link to="/admin/customers" className={styles.muted}>
        ← All customers
      </Link>
      {loading && <p className={styles.muted}>Loading…</p>}
      {error && <p className={styles.error}>{error.message}</p>}
      {c && (
        <>
          <h1 className={styles.title}>{c.name}</h1>
          <div className={`${styles.strip} ${styles.contact}`}>
            <div className={styles.row}>
              <span>Phone</span>
              <a href={`tel:${c.phone}`}>{c.phone}</a>
            </div>
            <div className={styles.row}>
              <span>Message on</span>
              <span>{contactText(c)}</span>
            </div>
            <div className={styles.row}>
              <span>Email</span>
              <a href={`mailto:${c.email}`} style={{ overflowWrap: 'anywhere' }}>
                {c.email}
              </a>
            </div>
            <div className={styles.row}>
              <span>Hall and room</span>
              <strong>
                {c.hostel}, room {c.room}
              </strong>
            </div>
            <div className={styles.row}>
              <span>Total paid</span>
              <strong>{formatNaira(c.paidKobo)}</strong>
            </div>
          </div>
          <h2 className={styles.h2}>{orderCount(c.orders)}</h2>
          <OrderList orders={c.history} />
        </>
      )}
    </AdminLayout>
  );
}
