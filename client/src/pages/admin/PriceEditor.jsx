import { useState } from 'react';
import * as api from '../../lib/adminApi.js';
import { useAdmin } from '../../lib/adminAuth.jsx';
import { koboToNairaInput, parseNairaToKobo } from '../../lib/money.js';
import buttons from '../../components/Buttons.module.css';
import styles from './admin.module.css';

/** Change or remove one shirt's price without opening the shirt. */
export function PriceEditor({ product, onSaved }) {
  const { sessionEnded } = useAdmin();
  const saved = product.priceKobo === null ? '' : koboToNairaInput(product.priceKobo);
  const [price, setPrice] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function save(priceKobo, text) {
    setBusy(true);
    setMessage('');
    try {
      await api.setPrice(product.id, priceKobo);
      setPrice(priceKobo === null ? '' : koboToNairaInput(priceKobo));
      setMessage(text);
      onSaved(priceKobo);
    } catch (err) {
      if (err instanceof api.AuthError) sessionEnded();
      else setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }

  function submit(e) {
    e.preventDefault();
    const kobo = parseNairaToKobo(price);
    if (kobo === null || kobo < 100) return setMessage('Enter a price in naira, like 8500.');
    save(kobo, 'Price saved.');
  }

  function remove() {
    const question = `Remove the price of "${product.name}"? It stays in the shop, but nobody can buy it until you add a price again.`;
    if (window.confirm(question)) save(null, 'Price removed.');
  }

  return (
    <form className={styles.priceForm} onSubmit={submit}>
      <label className={styles.priceField}>
        <span aria-hidden="true">₦</span>
        <input
          aria-label={`Price of ${product.name} in naira`}
          inputMode="decimal"
          placeholder="No price"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
      </label>
      <button type="submit" className={styles.iconButton} disabled={busy || price === saved}>
        Save
      </button>
      {product.priceKobo !== null && (
        <button
          type="button"
          className={`${buttons.textLink} ${styles.removePrice}`}
          disabled={busy}
          onClick={remove}
        >
          Remove price
        </button>
      )}
      <span className={styles.priceMessage} role="status">
        {message}
      </span>
    </form>
  );
}
