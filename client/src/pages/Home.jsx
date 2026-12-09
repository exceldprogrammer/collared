import { Link } from 'react-router-dom';
import { fetchProducts } from '../lib/api.js';
import { useAsync } from '../lib/useAsync.js';
import { WHATSAPP_URL } from '../lib/config.js';
import { Page } from '../components/Page.jsx';
import { CartButton } from '../components/CartButton.jsx';
import { ThemeToggle } from '../components/ThemeToggle.jsx';
import {
  FeaturedCard,
  FeaturedCardSkeleton,
  GridCard,
  GridCardSkeleton,
} from '../components/ProductCard.jsx';
import { ChatIcon, CollarMark } from '../components/Icons.jsx';
import { Status } from '../components/Status.jsx';
import { useDocumentTitle } from '../lib/useDocumentTitle.js';
import cards from '../components/ProductCard.module.css';
import buttons from '../components/Buttons.module.css';
import styles from './Home.module.css';

const STEPS = [
  ['Add shirts to your cart', 'Pick a size for each one.'],
  ['Pay online', 'Card, bank transfer or USSD through Paystack.'],
  ['We bring it to your room', 'Tell us your hostel and room number. Delivery is ₦500.'],
];

export default function Home() {
  const { data: products, error, loading } = useAsync(fetchProducts, 'products');
  const [featured, ...rest] = products ?? [];
  // Phones show two; tablets and up show four (CSS hides the extra two on phones).
  const grid = rest.slice(0, 4);
  useDocumentTitle(null);

  return (
    <Page>
      <header className={styles.hero}>
        <CollarMark className={styles.heroArt} />
        <div className={styles.topRow}>
          <div className={styles.brandRow}>
            <img
              src="/logo-mark.png"
              alt="Collared"
              width="44"
              height="44"
              className={styles.brandBadge}
            />
            <span className={styles.place}>Covenant University, Ota</span>
          </div>
          <div className={styles.topActions}>
            <nav className={styles.nav} aria-label="Main">
              <Link to="/shirts">Shirts</Link>
              <a href="#how">Delivery</a>
              {WHATSAPP_URL && (
                <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">
                  Size help
                </a>
              )}
            </nav>
            <ThemeToggle onPink />
            <CartButton badge="paper" />
          </div>
        </div>
        <div className={styles.heroBody}>
          <div className={styles.heroText}>
            <h1 className={styles.title}>Collared</h1>
            <p className={styles.tagline}>Wear confidence</p>
            <p className={styles.intro}>
              Shirts made for Covenant students. Order here and we bring it to your hostel room for
              ₦500.
            </p>
            <div className={styles.perks}>
              <span className={styles.perk}>Hostel delivery</span>
              <span className={styles.perk}>Sizes S to XXL</span>
              <span className={styles.perk}>Pay with Paystack</span>
            </div>
            <Link to="/shirts" className={styles.heroCta}>
              Shop the shirts
            </Link>
          </div>
          {/* Big logo beside the headline on laptops and desktops. */}
          <div className={styles.heroVisual} aria-hidden="true">
            <img src="/logo.jpg" alt="" width="360" height="360" className={styles.heroLogo} />
          </div>
        </div>
      </header>

      <div className={styles.sectionHead}>
        <h2 className={styles.h2}>This week&apos;s shirts</h2>
        <Link to="/shirts" className={styles.seeAll}>
          See all
        </Link>
      </div>

      {loading && (
        <>
          <p className="visually-hidden" role="status">
            Loading shirts…
          </p>
          <div className={styles.products}>
            <FeaturedCardSkeleton />
            <div className={`${cards.gridList} ${styles.grid}`}>
              {[0, 1, 2, 3].map((i) => (
                <GridCardSkeleton key={i} />
              ))}
            </div>
          </div>
        </>
      )}
      {error && <Status>Something went wrong loading the shirts. Refresh to try again.</Status>}
      {products && products.length === 0 && <Status>No shirts right now. Check back soon.</Status>}

      {featured && (
        <div className={styles.products}>
          <FeaturedCard product={featured} tone="white" />
          {grid.length > 0 && (
            <div className={`${cards.gridList} ${styles.grid}`}>
              {grid.map((p, i) => (
                <GridCard key={p.id} product={p} tone={i % 2 === 0 ? 'wine' : 'pink'} />
              ))}
            </div>
          )}
        </div>
      )}

      <Link to="/shirts" className={`${buttons.outline} ${styles.seeAllButton}`}>
        See all shirts
      </Link>

      <section id="how" className={styles.how}>
        <h2 className={`${styles.h2} ${styles.howTitle}`}>How hostel delivery works</h2>
        <ol className={styles.steps}>
          {STEPS.map(([title, text], i) => (
            <li key={title} className={styles.step}>
              <span className={styles.stepNumber}>{i + 1}</span>
              <div>
                <div className={styles.stepTitle}>{title}</div>
                <div className={styles.stepText}>{text}</div>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <div className={styles.closing}>
        <div className={styles.brandCard}>
          <img
            src="/logo.jpg"
            alt="Collared, wear confidence"
            width="200"
            height="200"
            loading="lazy"
            className={styles.brandLogo}
          />
        </div>

        <footer className={styles.footer}>
          <div className={styles.footerQuestion}>Not sure about your size?</div>
          {WHATSAPP_URL && (
            <a
              href={WHATSAPP_URL}
              className={styles.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ChatIcon />
              Message us on WhatsApp
            </a>
          )}
          <div className={styles.footerBottom}>
            <span className={styles.copyright}>© {new Date().getFullYear()} Collared</span>
            <Link to="/privacy" className={styles.footerLink}>
              Privacy
            </Link>
          </div>
        </footer>
      </div>
    </Page>
  );
}
