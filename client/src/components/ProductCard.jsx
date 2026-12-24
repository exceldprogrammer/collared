import { Link } from 'react-router-dom';
import { formatPrice } from '../lib/money.js';
import { ProductImage } from './ProductImage.jsx';
import styles from './ProductCard.module.css';

export function GridCard({ product }) {
  return (
    <Link to={`/shirts/${product.slug}`} className={styles.card}>
      <div className={`${styles.image} ${product.soldOut ? styles.soldOut : ''}`}>
        <ProductImage url={product.imageUrl} />
        {product.soldOut ? (
          <span className={`${styles.newPill} ${styles.soldOutPill}`}>Sold out</span>
        ) : (
          product.isNew && <span className={styles.newPill}>New</span>
        )}
      </div>
      <div className={styles.name}>{product.name}</div>
      <div className={styles.price}>{formatPrice(product.priceKobo)}</div>
    </Link>
  );
}

export function GridCardSkeleton() {
  return (
    <div className={styles.card} aria-hidden="true">
      <div className={`${styles.image} skeleton`} />
      <div className={`${styles.line} skeleton`} />
      <div className={`${styles.line} ${styles.short} skeleton`} />
    </div>
  );
}
