import styles from './Page.module.css';

// Page shell.
// wide (default): fills the screen; each page lays itself out per screen size.
// narrow: a centred reading column for short pages (order status, privacy, 404).
// framed: the original phone-width column on a backdrop (admin).
export function Page({ children, size = 'wide' }) {
  return (
    <div className={`${styles.page} ${styles[size]}`} data-page={size}>
      {children}
    </div>
  );
}
