import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { DELIVERY_TIME, WHATSAPP_URL } from '../lib/config.js';
import { CartButton } from './CartButton.jsx';
import { CloseIcon, MenuIcon, SearchIcon } from './Icons.jsx';
import { ThemeToggle } from './ThemeToggle.jsx';
import styles from './SiteHeader.module.css';

// Laptops show the links in a row; phones and tablets open them from a menu button.
export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <header className={styles.header}>
      <div className={styles.notice}>
        <span>Hostel delivery in {DELIVERY_TIME} for ₦500</span>
        <span className={styles.noticeExtra}>Pay by card, transfer or USSD</span>
        <span className={styles.noticeExtra}>Covenant University, Ota</span>
      </div>

      <div className={styles.bar}>
        <button
          type="button"
          className={`${styles.icon} ${styles.menuButton}`}
          aria-expanded={open}
          aria-controls="site-menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen(!open)}
        >
          {open ? <CloseIcon /> : <MenuIcon />}
        </button>

        <Link to="/" className={styles.brand} onClick={close}>
          <img src="/logo-mark.png" alt="" width="44" height="44" className={styles.badge} />
          <span>
            <span className={styles.brandName}>Collared</span>
            <span className={styles.tagline}>Wear confidence</span>
          </span>
        </Link>

        <nav
          id="site-menu"
          aria-label="Main"
          className={`${styles.nav} ${open ? styles.navOpen : ''}`}
          onClick={close}
        >
          <NavLink to="/" end>
            Home
          </NavLink>
          <NavLink to="/shirts">Shirts</NavLink>
          <Link to="/#how">How it works</Link>
          {WHATSAPP_URL && (
            <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">
              Size help
            </a>
          )}
        </nav>

        <div className={styles.actions}>
          <Link
            to="/shirts"
            className={`${styles.icon} ${styles.search}`}
            aria-label="Find a shirt"
          >
            <SearchIcon />
          </Link>
          <ThemeToggle />
          <CartButton />
        </div>
      </div>
    </header>
  );
}
