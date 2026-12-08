import { Link } from 'react-router-dom';
import { listProducts } from '../../lib/adminApi.js';
import { formatNaira } from '../../lib/money.js';
import { ShirtSilhouette } from '../../components/Icons.jsx';
import buttons from '../../components/Buttons.module.css';
import { AdminLayout } from './AdminLayout.jsx';
import { useAdminLoader } from './useAdminLoader.js';
import styles from './admin.module.css';

export default function AdminProducts() {
  const { data: products, error, loading } = useAdminLoader(listProducts, 'products');

  return (
    <AdminLayout>
      <div className={styles.headRow}>
        <h1 className={styles.title}>Products</h1>
        <Link
          to="/admin/products/new"
          className={`${buttons.outline}`}
          style={{ height: 44, padding: '0 16px' }}
        >
          Add product
        </Link>
      </div>
      {loading && <p className={styles.muted}>Loading…</p>}
      {error && <p className={styles.error}>{error.message}</p>}
      {products && products.length === 0 && <p className={styles.muted}>No products yet.</p>}
      {products && products.length > 0 && (
        <ul className={styles.list}>
          {products.map((p) => (
            <li key={p.id} className={styles.listItem}>
              <Link to={`/admin/products/${p.id}`} className={styles.listLink}>
                <span className={styles.thumb}>
                  {p.imageUrl ? (
                    <img
                      src={p.imageUrl}
                      alt=""
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <ShirtSilhouette size={44} tone="pink" />
                  )}
                </span>
                <span className={styles.grow}>
                  <span className={styles.strong}>{p.name}</span>
                  <span className={styles.muted}>
                    {formatNaira(p.priceKobo)} · {p.available} available
                  </span>
                </span>
                <span
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                    alignItems: 'flex-end',
                  }}
                >
                  {!p.isActive && <span className={styles.pill}>Hidden</span>}
                  {p.isNew && <span className={`${styles.pill} ${styles.pillWine}`}>New</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </AdminLayout>
  );
}
