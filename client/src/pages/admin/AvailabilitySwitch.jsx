import { useState } from 'react';
import * as api from '../../lib/adminApi.js';
import { useAdmin } from '../../lib/adminAuth.jsx';
import styles from './admin.module.css';

/** One tap marks a shirt available or sold out. Stock numbers stay as they are. */
export function AvailabilitySwitch({ product, inStock, onSaved }) {
  const { sessionEnded } = useAdmin();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const on = !product.soldOut;

  async function toggle() {
    setBusy(true);
    setError('');
    try {
      const { soldOut } = await api.setSoldOut(product.id, on);
      onSaved(soldOut);
    } catch (err) {
      if (err instanceof api.AuthError) sessionEnded();
      else setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  let note = `People can buy it. ${inStock} in stock.`;
  if (!on) note = 'Marked sold out. Nobody can buy it.';
  else if (inStock <= 0) note = 'Shows as sold out: every size has 0 in stock.';
  else if (!product.isActive) note = 'Hidden from the shop, so nobody can buy it.';
  else if (product.priceKobo === null) note = 'Nobody can buy it until it has a price.';

  return (
    <div className={styles.availability}>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={`${product.name}: available to buy`}
        className={styles.switch}
        disabled={busy}
        onClick={toggle}
      >
        <span className={styles.track} aria-hidden="true" />
        {on ? 'Available' : 'Sold out'}
      </button>
      <span className={styles.muted} role="status">
        {error || note}
      </span>
    </div>
  );
}
