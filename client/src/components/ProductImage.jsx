import { ShirtSilhouette } from './Icons.jsx';
import styles from './ProductImage.module.css';

// Fits the whole product photo in its box, or shows a plain silhouette without one.
export function ProductImage({ url, alt = '' }) {
  if (url) return <img className={styles.photo} src={url} alt={alt} loading="lazy" />;
  return (
    <span className={styles.silhouette}>
      <ShirtSilhouette size="100%" tone="pink" />
    </span>
  );
}
