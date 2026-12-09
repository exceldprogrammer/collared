import { NavLink, useNavigate } from 'react-router-dom';
import { useAdmin } from '../../lib/adminAuth.jsx';
import { Page } from '../../components/Page.jsx';
import { ThemeToggle } from '../../components/ThemeToggle.jsx';
import styles from './admin.module.css';

export function AdminLayout({ children }) {
  const { logout } = useAdmin();
  const navigate = useNavigate();
  return (
    <Page size="framed">
      <header className={styles.bar}>
        <span className={styles.brand}>
          <img src="/logo-mark.png" alt="" width="32" height="32" className={styles.brandBadge} />
          Collared admin
        </span>
        <nav className={styles.nav} aria-label="Admin">
          <NavLink to="/admin/orders">Orders</NavLink>
          <NavLink to="/admin" end>
            Products
          </NavLink>
          <button
            type="button"
            className={styles.navButton}
            onClick={async () => {
              await logout();
              navigate('/admin/login', { replace: true });
            }}
          >
            Log out
          </button>
          <ThemeToggle onPink />
        </nav>
      </header>
      <main className={styles.main}>{children}</main>
    </Page>
  );
}

export const STATUS_LABELS = Object.freeze({
  pending_payment: 'Awaiting payment',
  paid: 'Paid',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  expired: 'Expired',
});

export function StatusPill({ status }) {
  const tone = status === 'paid' ? styles.pillPink : status === 'delivered' ? styles.pillWine : '';
  return <span className={`${styles.pill} ${tone}`}>{STATUS_LABELS[status] ?? status}</span>;
}

export function formatDate(iso) {
  if (!iso) return '–';
  return new Date(iso).toLocaleString('en-NG', {
    timeZone: 'Africa/Lagos',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}
