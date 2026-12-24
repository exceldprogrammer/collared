import { Link } from 'react-router-dom';
import { WHATSAPP_URL } from '../lib/config.js';
import { ChatIcon } from './Icons.jsx';
import styles from './SiteFooter.module.css';

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.main}>
        <div className={styles.brand}>
          <img src="/logo-mark.png" alt="" width="52" height="52" className={styles.badge} />
          <div>
            <div className={styles.name}>Collared</div>
            <div className={styles.tagline}>Wear confidence</div>
          </div>
        </div>
        {WHATSAPP_URL && (
          <div className={styles.help}>
            <div className={styles.helpTitle}>Not sure about your size?</div>
            <p className={styles.helpText}>Send us a message and we&apos;ll help you pick.</p>
            <a
              href={WHATSAPP_URL}
              className={styles.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ChatIcon />
              Message us on WhatsApp
            </a>
          </div>
        )}
      </div>
      <div className={styles.bottom}>
        <span>© Collared</span>
        <Link to="/shirts">All shirts</Link>
        <Link to="/privacy">Privacy</Link>
      </div>
    </footer>
  );
}
