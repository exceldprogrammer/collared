import { useSearchParams } from 'react-router-dom';
import { fetchProducts } from '../lib/api.js';
import { useAsync } from '../lib/useAsync.js';
import { COLOURS, hasColour } from '../lib/shirtColours.js';
import { useDocumentTitle } from '../lib/useDocumentTitle.js';
import { Page } from '../components/Page.jsx';
import { GridCard, GridCardSkeleton } from '../components/ProductCard.jsx';
import { Status } from '../components/Status.jsx';
import cards from '../components/ProductCard.module.css';
import buttons from '../components/Buttons.module.css';
import styles from './Shirts.module.css';

// All shirts, with the colour and search kept in the address (?colour=blue&q=...)
// so Home can link to a colour and the back button works.
export default function Shirts() {
  const { data: products, error, loading } = useAsync(fetchProducts, 'products');
  const [params, setParams] = useSearchParams();
  useDocumentTitle('All shirts');

  const colour = COLOURS.find((c) => c.key === params.get('colour'))?.key ?? '';
  const onSale = COLOURS.filter((c) => products?.some((p) => hasColour(p.name, c.key)));
  const query = params.get('q') ?? '';
  const words = query.toLowerCase().trim();
  const shown = products?.filter(
    (p) => hasColour(p.name, colour) && (!words || p.name.toLowerCase().includes(words)),
  );

  const update = (key, value) =>
    setParams(
      (p) => {
        if (value) p.set(key, value);
        else p.delete(key);
        return p;
      },
      { replace: true },
    );

  return (
    <Page>
      <h1 className={styles.title}>All shirts</h1>

      <div className={styles.filters}>
        <input
          type="search"
          aria-label="Find a shirt by name"
          placeholder="Find a shirt"
          className={styles.search}
          value={query}
          onChange={(e) => update('q', e.target.value)}
        />
        <div className={styles.chips} role="group" aria-label="Colour">
          {[{ key: '', label: 'All' }, ...onSale].map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={colour === c.key}
              className={`${styles.chip} ${colour === c.key ? styles.chipOn : ''}`}
              onClick={() => update('colour', c.key)}
            >
              {c.label}
            </button>
          ))}
        </div>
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
      {products?.length === 0 && <Status>No shirts right now. Check back soon.</Status>}

      {products?.length > 0 && shown.length === 0 && (
        <div className={styles.none}>
          <p>No shirts match that.</p>
          <button type="button" className={buttons.textLink} onClick={() => setParams({})}>
            Show all shirts
          </button>
        </div>
      )}
      {shown?.length > 0 && (
        <div className={`${cards.gridList} ${styles.grid}`}>
          {shown.map((p) => (
            <GridCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </Page>
  );
}
