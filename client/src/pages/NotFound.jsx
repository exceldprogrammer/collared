import { Link } from 'react-router-dom';
import { Page } from '../components/Page.jsx';
import { useDocumentTitle } from '../lib/useDocumentTitle.js';
import buttons from '../components/Buttons.module.css';
import styles from './NotFound.module.css';

export default function NotFound() {
  useDocumentTitle('Page not found');
  return (
    <Page size="narrow">
      <div className={styles.content}>
        <span className={styles.code}>404</span>
        <h1 className={styles.title}>This page has gone missing</h1>
        <p className={styles.text}>The link may be old, or the page may have moved.</p>
        <Link to="/shirts" className={`${buttons.outline} ${styles.button}`}>
          See all shirts
        </Link>
        <Link to="/" className={styles.home}>
          Go to the home page
        </Link>
      </div>
    </Page>
  );
}
