import { ShirtSilhouette } from './Icons.jsx';
import styles from './ProductImage.module.css';

// Fills its blush box with the product photo (object-fit: cover), or shows the
// design's shirt silhouette when there is no photo.
export function ProductImage({ url, alt = '', silhouetteSize, tone, strokeWidth }) {
  if (url) return <img className={styles.img} src={url} alt={alt} loading="lazy" />;
  return <ShirtSilhouette size={silhouetteSize} tone={tone} strokeWidth={strokeWidth} />;
}
