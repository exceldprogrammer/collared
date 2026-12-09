import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCartProducts } from '../lib/useCartProducts.js';
import { MAX_PER_LINE } from '../lib/cartStore.js';
import { formatNaira, shirtCount, DELIVERY_FEE_KOBO } from '../lib/money.js';
import { Page } from '../components/Page.jsx';
import { BackButton } from '../components/BackButton.jsx';
import { ThemeToggle } from '../components/ThemeToggle.jsx';
import { ProductImage } from '../components/ProductImage.jsx';
import { QuantityStepper } from '../components/QuantityStepper.jsx';
import { Status } from '../components/Status.jsx';
import { BagIcon } from '../components/Icons.jsx';
import { useDocumentTitle } from '../lib/useDocumentTitle.js';
import buttons from '../components/Buttons.module.css';
import styles from './Cart.module.css';

export default function Cart() {
  const { cart, products, rows, error, loading } = useCartProducts();
  const navigate = useNavigate();
  useDocumentTitle('Your cart');

  // Drop shirts that are no longer sold, and lower quantities above current stock.
  useEffect(() => {
    if (!products) return;
    const next = [];
    let changed = false;
    for (const line of cart.lines) {
      const product = products.find((p) => p.id === line.productId);
      if (!product) {
        changed = true;
        continue;
      }
      const available = product.sizes.find((s) => s.size === line.size)?.available ?? 0;
      if (available > 0 && line.quantity > available) {
        next.push({ ...line, quantity: available });
        changed = true;
      } else {
        next.push(line);
      }
    }
    if (changed) cart.replace(next);
  }, [products, cart]);

  const buyable = rows.filter((r) => r.available > 0);
  const hasSoldOut = rows.length !== buyable.length;
  const subtotal = buyable.reduce((sum, r) => sum + r.product.priceKobo * r.line.quantity, 0);
  const isEmpty = cart.lines.length === 0;

  return (
    <Page>
      <div className={styles.top}>
        <BackButton to="/" />
        <ThemeToggle />
      </div>
      <div className={styles.titleRow}>
        <h1 className={styles.title}>Your cart</h1>
        {!isEmpty && <span className={styles.count}>{shirtCount(cart.count)}</span>}
      </div>

      {isEmpty ? (
        <>
          <div className={styles.emptyState}>
            <span className={styles.emptyIcon}>
              <BagIcon stroke="var(--wine)" />
            </span>
            <p className={styles.empty}>Your cart is empty</p>
            <p className={styles.emptyText}>Pick a shirt and a size, and it will show up here.</p>
          </div>
          <Link to="/shirts" className={`${buttons.outline} ${styles.emptyButton}`}>
            See all shirts
          </Link>
        </>
      ) : loading ? (
        <Status>Loading your cart…</Status>
      ) : error ? (
        <Status>Something went wrong. Try again.</Status>
      ) : (
        <div className={styles.layout}>
          <div className={styles.items}>
            <div className={styles.list}>
              {rows.map(({ line, product, available }, i) => (
                <div key={`${line.productId}-${line.size}`} className={styles.row}>
                  <div className={styles.image}>
                    <ProductImage
                      url={product.imageUrl}
                      silhouetteSize={76}
                      tone={i % 2 === 0 ? 'pink' : 'wine'}
                      strokeWidth={2}
                    />
                  </div>
                  <div className={styles.details}>
                    <div className={styles.nameRow}>
                      <span className={styles.name}>{product.name}</span>
                      <span className={styles.price}>
                        {formatNaira(product.priceKobo * line.quantity)}
                      </span>
                    </div>
                    <span className={styles.size}>Size {line.size}</span>
                    <div className={styles.actions}>
                      {available > 0 ? (
                        <QuantityStepper
                          value={line.quantity}
                          max={Math.min(MAX_PER_LINE, available)}
                          label={`${product.name}, size ${line.size}`}
                          onChange={(q) => cart.setQuantity(line.productId, line.size, q)}
                        />
                      ) : (
                        <span className={styles.soldOut}>Sold out in this size</span>
                      )}
                      <button
                        type="button"
                        className={styles.remove}
                        aria-label={`Remove ${product.name}, size ${line.size}`}
                        onClick={() => cart.remove(line.productId, line.size)}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <Link to="/shirts" className={styles.keepShopping}>
              Keep shopping
            </Link>
          </div>

          <div className={styles.aside}>
            <div className={styles.summary}>
              <div className={styles.summaryRow}>
                <span>Subtotal</span>
                <span>{formatNaira(subtotal)}</span>
              </div>
              <div className={styles.summaryRow}>
                <span>Delivery to your hostel room</span>
                <span>₦500</span>
              </div>
            </div>

            {hasSoldOut && (
              <p className={styles.soldOutNotice} role="status">
                Remove sold out shirts to check out.
              </p>
            )}

            <div className={styles.totalBar}>
              <div className={styles.totalInfo}>
                <span className={styles.totalLabel}>Total</span>
                <span className={styles.totalValue}>
                  {formatNaira(subtotal + DELIVERY_FEE_KOBO)}
                </span>
              </div>
              <button
                type="button"
                className={`${buttons.primary} ${styles.checkout}`}
                disabled={buyable.length === 0 || hasSoldOut}
                onClick={() => navigate('/checkout')}
              >
                Checkout
              </button>
            </div>
          </div>
        </div>
      )}
    </Page>
  );
}
