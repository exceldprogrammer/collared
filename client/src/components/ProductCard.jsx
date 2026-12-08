import { Link } from 'react-router-dom';
import { formatNaira } from '../lib/money.js';
import { ProductImage } from './ProductImage.jsx';
import { ArrowIcon } from './Icons.jsx';
import styles from './ProductCard.module.css';

export function FeaturedCard({ product, tone = 'white' }) {
  return (
    <Link to={`/shirts/${product.slug}`} className={styles.featured}>
      <div className={styles.featuredImage}>
        <ProductImage url={product.imageUrl} silhouetteSize={190} tone={tone} strokeWidth={1.5} />
        {product.isNew && <span className={styles.newPill}>New</span>}
        <span className={styles.arrow}>
          <ArrowIcon />
        </span>
      </div>
      <div className={styles.featuredInfo}>
        <span className={styles.featuredName}>{product.name}</span>
        <span className={styles.featuredPrice}>{formatNaira(product.priceKobo)}</span>
      </div>
      <div className={styles.featuredSizes}>Sizes S to XXL</div>
    </Link>
  );
}

export function GridCard({ product, tone = 'wine' }) {
  return (
    <Link to={`/shirts/${product.slug}`} className={styles.grid}>
      <div className={styles.gridImage}>
        <ProductImage url={product.imageUrl} silhouetteSize={136} tone={tone} strokeWidth={1.5} />
      </div>
      <div className={styles.gridName}>{product.name}</div>
      <div className={styles.gridPrice}>{formatNaira(product.priceKobo)}</div>
    </Link>
  );
}

export function FeaturedCardSkeleton() {
  return (
    <div className={styles.featured} aria-hidden="true">
      <div className={`${styles.featuredImage} skeleton`} />
      <div className={`${styles.skeletonLine} ${styles.skeletonName} skeleton`} />
      <div className={`${styles.skeletonLine} ${styles.skeletonPrice} skeleton`} />
    </div>
  );
}

export function GridCardSkeleton() {
  return (
    <div className={styles.grid} aria-hidden="true">
      <div className={`${styles.gridImage} skeleton`} />
      <div className={`${styles.skeletonLine} ${styles.skeletonName} skeleton`} />
      <div className={`${styles.skeletonLine} ${styles.skeletonPrice} skeleton`} />
    </div>
  );
}
