import { fetchProducts } from '../lib/api.js';
import { useAsync } from '../lib/useAsync.js';
import { Page } from '../components/Page.jsx';
import { BackButton } from '../components/BackButton.jsx';
import { CartButton } from '../components/CartButton.jsx';
import { ThemeToggle } from '../components/ThemeToggle.jsx';
import { GridCard, GridCardSkeleton } from '../components/ProductCard.jsx';
import { TONE_CYCLE } from '../components/Icons.jsx';
import { Status } from '../components/Status.jsx';
import { useDocumentTitle } from '../lib/useDocumentTitle.js';
import cards from '../components/ProductCard.module.css';
import styles from './Shirts.module.css';

// Not in the designs: built from the Cart page header and the Home grid.
export default function Shirts() {
  const { data: products, error, loading } = useAsync(fetchProducts, 'products');
  useDocumentTitle('All shirts');

  return (
    <Page>
      <div className={styles.top}>
        <BackButton to="/" />
        <div className={styles.actions}>
          <ThemeToggle />
          <CartButton />
        </div>
      </div>
      <div className={styles.titleRow}>
        <h1 className={styles.title}>All shirts</h1>
        {products && products.length > 0 && (
          <span className={styles.count}>
            {products.length} {products.length === 1 ? 'style' : 'styles'}
          </span>
        )}
      </div>

      {loading && (
        <>
          <p className="visually-hidden" role="status">
            Loading shirts…
          </p>
          <div className={`${cards.gridList} ${styles.grid}`}>
            {[0, 1, 2, 3].map((i) => (
              <GridCardSkeleton key={i} />
            ))}
          </div>
        </>
      )}
      {error && <Status>Something went wrong loading the shirts. Refresh to try again.</Status>}
      {products && products.length === 0 && <Status>No shirts right now. Check back soon.</Status>}

      {products && products.length > 0 && (
        <div className={`${cards.gridList} ${styles.grid}`}>
          {products.map((p, i) => (
            <GridCard key={p.id} product={p} tone={TONE_CYCLE[(i + 1) % 3]} />
          ))}
        </div>
      )}
    </Page>
  );
}
