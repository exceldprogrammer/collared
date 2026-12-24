import { Link } from 'react-router-dom';
import { useCart } from '../lib/cart.jsx';
import { shirtCount } from '../lib/money.js';
import { BagIcon } from './Icons.jsx';
import styles from './CartButton.module.css';

// Bag icon with a live item count.
export function CartButton() {
  const { count } = useCart();
  return (
    <Link to="/cart" className={styles.button} aria-label={`Cart, ${shirtCount(count)}`}>
      <BagIcon stroke="currentColor" />
      {count > 0 && <span className={styles.badge}>{count}</span>}
    </Link>
  );
}
