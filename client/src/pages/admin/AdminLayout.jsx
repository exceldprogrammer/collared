import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAdmin } from '../../lib/adminAuth.jsx';
import { countWaiting } from '../../lib/adminApi.js';
import { Page } from '../../components/Page.jsx';
import { ThemeToggle } from '../../components/ThemeToggle.jsx';
import styles from './admin.module.css';

const TABS = [
  ['/admin/orders', 'Orders'],
  ['/admin/customers', 'Customers'],
  ['/admin', 'Clothes'],
];

const COUNT_EVERY_MS = 30_000;
let lastCount = 0; // shown at once when moving between admin pages

/** Orders the owner has something to do for: a payment to check, or a delivery. Checks again while the page is open. */
function useToDo(refresh) {
  const [count, setCount] = useState(lastCount);
  useEffect(() => {
    let stopped = false;
    const load = () => {
      if (document.hidden) return;
      countWaiting().then(
        ({ toConfirm, toDeliver }) => {
          lastCount = toConfirm + toDeliver;
          if (!stopped) setCount(lastCount);
        },
        () => {}, // only a hint: the pages themselves report problems
      );
    };
    load();
    const timer = setInterval(load, COUNT_EVERY_MS);
    document.addEventListener('visibilitychange', load);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
    };
  }, [refresh]);
  return count;
}

// One set of markup, three layouts (see admin.module.css):
// `refresh`: any value; when it changes, the number on the Orders tab is loaded again.
// phone: tabs at the bottom, tablet: tabs in the top bar, laptop: a sidebar.
export function AdminLayout({ children, refresh }) {
  const { logout } = useAdmin();
  const toDo = useToDo(refresh);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const current = TABS.find(([to]) => pathname.startsWith(to))[0];
  return (
    <Page size="admin">
      <div className={styles.shell}>
        <header className={styles.bar}>
          <span className={styles.brand}>
            <img src="/logo-mark.png" alt="" width="32" height="32" className={styles.brandBadge} />
            Collared admin
          </span>
          <nav className={styles.nav} aria-label="Admin">
            {TABS.map(([to, label]) => (
              <Link key={to} to={to} aria-current={to === current ? 'page' : undefined}>
                {label}
                {to === '/admin/orders' && toDo > 0 && (
                  <span className={styles.count}>
                    {toDo}
                    <span className="visually-hidden"> to handle</span>
                  </span>
                )}
              </Link>
            ))}
          </nav>
          <div className={styles.actions}>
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
            <ThemeToggle />
          </div>
        </header>
        <main className={styles.main}>{children}</main>
      </div>
    </Page>
  );
}

export const STATUS_LABELS = Object.freeze({
  transfer_claimed: 'Check payment',
  pending_payment: 'Awaiting payment',
  paid: 'Paid, to deliver',
  sent: 'Sent',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  expired: 'Expired',
});

export function StatusPill({ status }) {
  const tone =
    status === 'transfer_claimed'
      ? styles.pillRose
      : status === 'paid'
        ? styles.pillPink
        : status === 'delivered' || status === 'sent'
          ? styles.pillWine
          : '';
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
