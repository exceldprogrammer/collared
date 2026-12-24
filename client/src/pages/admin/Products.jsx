import { Link, useLocation } from 'react-router-dom';
import { listProducts } from '../../lib/adminApi.js';
import { ProductImage } from '../../components/ProductImage.jsx';
import buttons from '../../components/Buttons.module.css';
import { AdminLayout } from './AdminLayout.jsx';
import { AvailabilitySwitch } from './AvailabilitySwitch.jsx';
import { PriceEditor } from './PriceEditor.jsx';
import { useAdminLoader } from './useAdminLoader.js';
import styles from './admin.module.css';

export default function AdminProducts() {
  const { data: products, setData, error, loading } = useAdminLoader(listProducts, 'products');
  const saved = (id, field) => (value) =>
    setData((all) => all.map((p) => (p.id === id ? { ...p, [field]: value } : p)));
  const removed = useLocation().state?.removed;

  return (
    <AdminLayout>
      <div className={styles.headRow}>
        <h1 className={styles.title}>Clothes</h1>
        <Link
          to="/admin/products/new"
          className={`${buttons.outline}`}
          style={{ height: 44, padding: '0 16px' }}
        >
          Add clothes
        </Link>
      </div>
      {removed && (
        <p className={styles.success} role="status">
          {removed.outcome === 'hidden'
            ? `"${removed.name}" has orders, so it was hidden from the shop and kept here.`
            : `"${removed.name}" was deleted.`}
        </p>
      )}
      {loading && <p className={styles.muted}>Loading…</p>}
      {error && <p className={styles.error}>{error.message}</p>}
      {products && products.length === 0 && <p className={styles.muted}>No clothes yet.</p>}
      {products && products.length > 0 && (
        <ul className={`${styles.list} ${styles.productGrid}`}>
          {products.map((p) => (
            <li key={p.id} className={`${styles.listItem} ${styles.productCard}`}>
              <Link to={`/admin/products/${p.id}`} className={styles.listLink}>
                <span className={styles.thumb}>
                  <ProductImage url={p.imageUrl} />
                </span>
                <span className={styles.grow}>
                  <span className={styles.strong}>{p.name}</span>
                  <span className={styles.muted}>Edit photos, sizes and stock</span>
                </span>
                <span className={styles.tags}>
                  {!p.isActive && <span className={styles.pill}>Hidden</span>}
                  {p.isNew && <span className={`${styles.pill} ${styles.pillWine}`}>New</span>}
                </span>
              </Link>
              <AvailabilitySwitch
                product={p}
                inStock={p.available}
                onSaved={saved(p.id, 'soldOut')}
              />
              <PriceEditor product={p} onSaved={saved(p.id, 'priceKobo')} />
            </li>
          ))}
        </ul>
      )}
    </AdminLayout>
  );
}
