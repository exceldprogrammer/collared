import { useState } from 'react';
import { Link } from 'react-router-dom';
import { listCustomers } from '../../lib/adminApi.js';
import { formatNaira } from '../../lib/money.js';
import { AdminLayout, formatDate } from './AdminLayout.jsx';
import { useAdminLoader } from './useAdminLoader.js';
import styles from './admin.module.css';

export const orderCount = (n) => `${n} ${n === 1 ? 'order' : 'orders'}`;

// Everyone who has ordered, newest first. The list is small enough to search here.
export default function AdminCustomers() {
  const { data: customers, error, loading } = useAdminLoader(listCustomers, 'customers');
  const [search, setSearch] = useState('');
  const words = search.trim().toLowerCase();
  const shown = customers?.filter((c) =>
    [c.name, c.phone, c.email, `${c.hostel} ${c.room}`].some((v) =>
      v.toLowerCase().includes(words),
    ),
  );

  return (
    <AdminLayout>
      <div className={styles.headRow}>
        <h1 className={styles.title}>Customers</h1>
        {customers?.length > 0 && <span className={styles.muted}>{customers.length} in total</span>}
      </div>
      {loading && <p className={styles.muted}>Loading…</p>}
      {error && <p className={styles.error}>{error.message}</p>}
      {customers?.length === 0 && (
        <p className={styles.muted}>Nobody has ordered yet. They will show up here.</p>
      )}
      {customers?.length > 0 && (
        <>
          <label className={`${styles.label} ${styles.filter}`}>
            Search
            <input
              type="search"
              className={styles.input}
              placeholder="Name, phone, email or hall"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          {shown.length === 0 && <p className={styles.muted}>No customers match that.</p>}
          {shown.length > 0 && (
            <>
              <div className={styles.orderHead} aria-hidden="true">
                <span>Customer</span>
                <span>Hall and room</span>
                <span>Phone and email</span>
                <span>Last order</span>
                <span>Paid</span>
              </div>
              <ul className={styles.list}>
                {shown.map((c) => (
                  <li key={c.id} className={styles.listItem}>
                    <Link
                      to={`/admin/customers/${c.id}`}
                      className={`${styles.listLink} ${styles.orderLink}`}
                    >
                      <span className={`${styles.strong} ${styles.orderName}`}>{c.name}</span>
                      <span className={`${styles.muted} ${styles.orderPlace}`}>
                        {c.hostel}, room {c.room}
                      </span>
                      <span className={`${styles.muted} ${styles.orderWhen}`}>
                        {c.phone} · {c.email}
                      </span>
                      <span className={`${styles.muted} ${styles.orderStatus}`}>
                        {orderCount(c.orders)}
                        <span className={styles.onlyLaptop}>, {formatDate(c.lastOrderAt)}</span>
                      </span>
                      <span className={`${styles.strong} ${styles.orderTotal}`}>
                        {formatNaira(c.paidKobo)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </AdminLayout>
  );
}
