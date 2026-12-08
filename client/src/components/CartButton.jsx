import { Link } from 'react-router-dom';
import { useCart } from '../lib/cart.jsx';
import { shirtCount } from '../lib/money.js';
import { BagIcon } from './Icons.jsx';
import styles from './CartButton.module.css';

// Wine circle with a live item count. badge="paper" on the pink hero, "pink" elsewhere.
export function CartButton({ badge = 'pink' }) {
  const { count } = useCart();
  return (
    <Link to="/cart" className={styles.button} aria-label={`Cart, ${shirtCount(count)}`}>
      <BagIcon />
      {count > 0 && (
        <span className={`${styles.badge} ${badge === 'paper' ? styles.paper : styles.pink}`}>
          {count}
        </span>
      )}
    </Link>
  );
}
