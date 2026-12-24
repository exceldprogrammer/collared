import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { fetchProducts } from '../lib/api.js';
import { useAsync } from '../lib/useAsync.js';
import { DELIVERY_TIME, WHATSAPP_URL } from '../lib/config.js';
import { COLOURS, hasColour } from '../lib/shirtColours.js';
import { useDocumentTitle } from '../lib/useDocumentTitle.js';
import { Page } from '../components/Page.jsx';
import { ProductImage } from '../components/ProductImage.jsx';
import { GridCard, GridCardSkeleton } from '../components/ProductCard.jsx';
import {
  ArrowRightIcon,
  BedIcon,
  CollarMark,
  RulerIcon,
  TickIcon,
  TransferIcon,
} from '../components/Icons.jsx';
import { Status } from '../components/Status.jsx';
import cards from '../components/ProductCard.module.css';
import buttons from '../components/Buttons.module.css';
import styles from './Home.module.css';

const STEPS = [
  ['Pick your shirts', 'Choose a colour and a size for each one.'],
  ['Transfer the money', 'We show you the account. Pay from your bank app, then tell us.'],
  [
    'We bring it to your room',
    `It comes ${DELIVERY_TIME} after we confirm your payment. Delivery is ₦500.`,
  ],
];

const FACTS = [
  [BedIcon, 'Hostel delivery', `To your room in ${DELIVERY_TIME}, for ₦500`],
  [TransferIcon, 'Bank transfer', 'No card details needed'],
  [TickIcon, 'Checked by a person', 'We confirm every payment ourselves'],
  [RulerIcon, 'Sizes S to XXL', 'With a size guide on every shirt'],
];

export default function Home() {
  const { data: products, error, loading } = useAsync(fetchProducts, 'products');
  const { hash } = useLocation();
  useDocumentTitle(null);

  // The pictures on this page are the shop's own product photos.
  const colours = COLOURS.filter((c) => products?.some((p) => hasColour(p.name, c.key)));
  const photoOf = (key) => products?.find((p) => p.imageUrl && hasColour(p.name, key))?.imageUrl;

  // "How it works" in the menu links to /#how from any page.
  useEffect(() => {
    if (hash === '#how') document.getElementById('how')?.scrollIntoView();
  }, [hash, loading]);

  return (
    <Page>
      <section className={styles.hero}>
        <div className={styles.heroText}>
          <p className={styles.script}>Collared</p>
          <h1 className={styles.title}>Wear confidence</h1>
          <p className={styles.intro}>
            Long-sleeve shirts for Covenant students, brought to your hostel room.
          </p>
          <Link to="/shirts" className={`${buttons.primary} ${styles.cta}`}>
            Shop the shirts <ArrowRightIcon />
          </Link>
        </div>
        <div className={styles.heroArt} aria-hidden="true">
          <CollarMark className={styles.watermark} />
          {[
            ['green', styles.heroLeft],
            ['pink', styles.heroRight],
            ['blue', styles.heroFront],
          ].map(
            ([key, place]) =>
              photoOf(key) && <img key={key} src={photoOf(key)} alt="" className={place} />,
          )}
        </div>
      </section>

      <nav className={styles.colours} aria-label="Shop by colour">
        {colours.map((c) => (
          <Link key={c.key} to={`/shirts?colour=${c.key}`} className={styles.colour}>
            <span className={styles.circle}>
              <ProductImage url={photoOf(c.key)} />
            </span>
            {c.label}
          </Link>
        ))}
      </nav>

      <section className={styles.promos} aria-label="Highlights">
        <Promo title="The white shirt" text="Goes with everything you own." art={photoOf('white')}>
          <Link to="/shirts?colour=white">See white shirts</Link>
        </Promo>
        <Promo title="Something bolder" text="Stripes, in soft colours." art={photoOf('striped')}>
          <Link to="/shirts?colour=striped">See striped shirts</Link>
        </Promo>
        <Promo title="Find your size" text="Unsure? Ask before you order." art={photoOf('pink')}>
          {WHATSAPP_URL ? (
            <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">
              Ask on WhatsApp
            </a>
          ) : (
            <Link to="/shirts">Open a size guide</Link>
          )}
        </Promo>
      </section>

      <section className={styles.shop}>
        <h2 className={styles.h2}>Our shirts</h2>
        {loading && (
          <>
            <p className="visually-hidden" role="status">
              Loading shirts…
            </p>
            <div className={`${cards.gridList} ${styles.grid}`}>
              {[0, 1, 2, 3, 4].map((i) => (
                <GridCardSkeleton key={i} />
              ))}
            </div>
          </>
        )}
        {error && <Status>Something went wrong loading the shirts. Refresh to try again.</Status>}
        {products?.length === 0 && <Status>No shirts right now. Check back soon.</Status>}
        {products?.length > 0 && (
          <>
            <div className={`${cards.gridList} ${styles.grid}`}>
              {products.slice(0, 10).map((p) => (
                <GridCard key={p.id} product={p} />
              ))}
            </div>
            <Link to="/shirts" className={`${buttons.outline} ${styles.seeAll}`}>
              See all shirts
            </Link>
          </>
        )}
      </section>

      <section id="how" className={styles.how}>
        <h2 className={styles.h2}>How it works</h2>
        <ol className={styles.steps}>
          {STEPS.map(([title, text], i) => (
            <li key={title} className={styles.step}>
              <span className={styles.stepNumber}>{i + 1}</span>
              <div>
                <h3 className={styles.stepTitle}>{title}</h3>
                <p className={styles.stepText}>{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <ul className={styles.facts}>
        {FACTS.map(([Icon, title, text]) => (
          <li key={title} className={styles.fact}>
            <span className={styles.factIcon}>
              <Icon />
            </span>
            <span>
              <strong className={styles.factTitle}>{title}</strong>
              {text}
            </span>
          </li>
        ))}
      </ul>
    </Page>
  );
}

function Promo({ title, text, art, children }) {
  return (
    <div className={styles.promo}>
      <div className={styles.promoText}>
        <h2 className={styles.promoTitle}>{title}</h2>
        <p>{text}</p>
        {children}
      </div>
      {art && <img src={art} alt="" className={styles.promoArt} />}
    </div>
  );
}
