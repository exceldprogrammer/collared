import { SiteFooter } from './SiteFooter.jsx';
import { SiteHeader } from './SiteHeader.jsx';
import styles from './Page.module.css';

// Page shell. Shop pages get the site header and footer:
//   wide (default): fills the screen; each page lays itself out per screen size.
//   narrow: a centred reading column for short pages (order status, privacy, 404).
// Admin pages bring their own menu:
//   admin: a bare full-width page.
//   framed: a phone-width column on a backdrop (admin login).
export function Page({ children, size = 'wide' }) {
  if (size === 'admin' || size === 'framed') {
    return (
      <div className={`${styles.page} ${styles[size] ?? ''}`} data-page={size}>
        {children}
      </div>
    );
  }
  return (
    <div className={styles.page} data-page={size}>
      <SiteHeader />
      <main className={`${styles.content} ${styles[size] ?? ''}`}>{children}</main>
      <SiteFooter />
    </div>
  );
}
