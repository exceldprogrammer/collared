import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { fetchProduct } from '../lib/api.js';
import { useAsync } from '../lib/useAsync.js';
import { useCart } from '../lib/cart.jsx';
import { formatNaira, formatPrice } from '../lib/money.js';
import { DELIVERY_TIME, WHATSAPP_URL } from '../lib/config.js';
import { Page } from '../components/Page.jsx';
import { BackButton } from '../components/BackButton.jsx';
import { ProductImage } from '../components/ProductImage.jsx';
import { SizeChips } from '../components/SizeChips.jsx';
import { BottomBar } from '../components/BottomBar.jsx';
import { SizeGuideSheet } from '../components/SizeGuideSheet.jsx';
import { HostelIcon } from '../components/Icons.jsx';
import { Status } from '../components/Status.jsx';
import { useDocumentTitle } from '../lib/useDocumentTitle.js';
import buttons from '../components/Buttons.module.css';
import styles from './Product.module.css';

const SWIPE_PX = 40;
const TOAST_MS = 4000;

export default function Product() {
  const { slug } = useParams();
  const { data: product, error, loading } = useAsync(() => fetchProduct(slug), slug);
  useDocumentTitle(product?.name ?? (loading ? null : 'Shirt not found'));

  if (loading || error || !product) {
    return (
      <Page>
        <div className={styles.plainTop}>
          <BackButton to="/shirts" />
        </div>
        {loading && <Status>Loading…</Status>}
        {error && <Status>Something went wrong. Try again.</Status>}
        {!loading && !error && !product && (
          <Status>
            We couldn&apos;t find that shirt. <Link to="/shirts">See all shirts</Link>
          </Status>
        )}
      </Page>
    );
  }

  // key resets the size, photo and messages when moving between products.
  return <ProductView key={product.id} product={product} />;
}

function ProductView({ product }) {
  const cart = useCart();
  const [photo, setPhoto] = useState(0);
  const [size, setSize] = useState(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [announce, setAnnounce] = useState('');
  const [toast, setToast] = useState(null); // { id, text } after a successful add
  const swipeStart = useRef(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const images = product.images;
  const current = images[photo];
  const soldOut = product.sizes.every((s) => s.available <= 0);
  const forSale = product.priceKobo !== null && !soldOut;

  function onPointerDown(e) {
    swipeStart.current = e.clientX;
  }
  function onPointerUp(e) {
    if (swipeStart.current === null || images.length < 2) return;
    const dx = e.clientX - swipeStart.current;
    swipeStart.current = null;
    if (dx <= -SWIPE_PX) setPhoto((p) => Math.min(images.length - 1, p + 1));
    if (dx >= SWIPE_PX) setPhoto((p) => Math.max(0, p - 1));
  }

  function choose(s) {
    setSize(s);
    setNotice('');
  }

  function addToCart() {
    const available = product.sizes.find((s) => s.size === size)?.available ?? 0;
    if (cart.add(product.id, size, available)) {
      setNotice('');
      setAnnounce(`Added ${product.name}, size ${size}, to your cart.`);
      setToast({ id: Date.now(), text: `Size ${size} added to your cart` });
    } else {
      setNotice('You already have the most you can buy in this size.');
      setAnnounce('');
      setToast(null);
    }
  }

  return (
    <Page>
      {/* Phones: one column. Laptops: photos on the left, details and buying on the right. */}
      <div className={styles.layout}>
        <div className={styles.gallery}>
          <div
            className={styles.imageArea}
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerCancel={() => (swipeStart.current = null)}
          >
            <ProductImage url={current?.url} alt={product.name} />
            <div className={styles.overlay}>
              <BackButton to="/shirts" filled />
            </div>
            {images.length > 0 && (
              <span className={styles.counter}>
                {photo + 1} of {images.length}
              </span>
            )}
          </div>

          {images.length > 1 && (
            <div className={styles.thumbs}>
              {images.map((img, i) => (
                <button
                  key={img.url}
                  type="button"
                  aria-label={`Photo ${i + 1}`}
                  aria-pressed={i === photo}
                  onClick={() => setPhoto(i)}
                  className={`${styles.thumb} ${i === photo ? styles.thumbSelected : ''}`}
                >
                  <ProductImage url={img.url} />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className={styles.panel}>
          <div className={styles.info}>
            <div className={styles.nameRow}>
              <h1 className={styles.name}>{product.name}</h1>
              <span className={styles.price}>{formatPrice(product.priceKobo)}</span>
            </div>
            {product.description && <p className={styles.description}>{product.description}</p>}
          </div>

          <div className={styles.sizeSection}>
            <div className={styles.sizeHead}>
              <span className={styles.sizeLabel}>Size</span>
              <button
                type="button"
                className={`${buttons.textLink} ${styles.guideLink}`}
                onClick={() => setGuideOpen(true)}
              >
                Size guide
              </button>
            </div>
            <SizeChips sizes={product.sizes} selected={size} onSelect={choose} />
            {notice && <p className={styles.notice}>{notice}</p>}
          </div>

          <div className={styles.delivery}>
            <HostelIcon />
            <span>Delivered to your hostel room in {DELIVERY_TIME} for ₦500</span>
          </div>

          {forSale ? (
            <BottomBar className={styles.buyBar}>
              {toast && (
                <div key={toast.id} className={styles.toast}>
                  <span className={styles.toastCheck} aria-hidden="true">
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M5 12l5 5 9-10" />
                    </svg>
                  </span>
                  <span className={styles.toastText}>{toast.text}</span>
                  <Link to="/cart" className={styles.toastLink}>
                    View cart
                  </Link>
                </div>
              )}
              <div className={styles.barInfo}>
                <span className={styles.barPrice}>{formatNaira(product.priceKobo)}</span>
                <span className={styles.barSize}>{size ? `Size ${size}` : 'Pick a size'}</span>
              </div>
              <button
                type="button"
                className={`${buttons.primary} ${styles.addButton}`}
                disabled={!size}
                onClick={addToCart}
              >
                Add to cart
              </button>
            </BottomBar>
          ) : (
            <div className={styles.notForSale}>
              <p>
                {soldOut
                  ? 'This shirt is sold out right now. Check back soon.'
                  : "You can't buy this shirt yet. The price is coming soon."}
              </p>
              {WHATSAPP_URL && (
                <a
                  href={WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttons.outline}
                >
                  {soldOut ? 'Ask on WhatsApp' : 'Ask for the price on WhatsApp'}
                </a>
              )}
            </div>
          )}
        </div>
      </div>

      <p className="visually-hidden" aria-live="polite">
        {announce}
      </p>

      <SizeGuideSheet open={guideOpen} onClose={() => setGuideOpen(false)} sizes={product.sizes} />
    </Page>
  );
}
