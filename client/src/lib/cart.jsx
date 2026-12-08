import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  STORAGE_KEY,
  LEGACY_STORAGE_KEY,
  parseCart,
  addOne,
  setQuantity,
  removeLine,
  totalQuantity,
} from './cartStore.js';

const CartContext = createContext(null);

function load() {
  try {
    const storage = window.localStorage;
    const current = storage.getItem(STORAGE_KEY);
    if (current !== null) return parseCart(current);
    // First visit since the rename: carry the old cart over, then drop the old key.
    const legacy = storage.getItem(LEGACY_STORAGE_KEY);
    if (legacy === null) return [];
    const lines = parseCart(legacy);
    storage.setItem(STORAGE_KEY, JSON.stringify(lines));
    storage.removeItem(LEGACY_STORAGE_KEY);
    return lines;
  } catch {
    return [];
  }
}

export function CartProvider({ children }) {
  const [cart, setCart] = useState(load);
  // Always-current copy, so quick taps in a row each build on the latest cart.
  const latest = useRef(cart);

  const update = useCallback((fn) => {
    const next = fn(latest.current);
    if (next === latest.current) return next;
    latest.current = next;
    setCart(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage full or blocked: the cart still works for this visit.
    }
    return next;
  }, []);

  // Keep several open tabs in sync.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== STORAGE_KEY) return;
      latest.current = parseCart(e.newValue);
      setCart(latest.current);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const actions = useMemo(
    () => ({
      add(productId, size, available) {
        let added = false;
        update((c) => {
          const r = addOne(c, productId, size, available);
          added = r.added;
          return r.cart;
        });
        return added;
      },
      setQuantity: (productId, size, q) => update((c) => setQuantity(c, productId, size, q)),
      remove: (productId, size) => update((c) => removeLine(c, productId, size)),
      clear: () => update(() => []),
      // Replace all lines at once (used to drop or clamp lines after a stock check).
      replace: (next) => update(() => parseCart(JSON.stringify(next))),
    }),
    [update],
  );

  const value = useMemo(
    () => ({ ...actions, lines: cart, count: totalQuantity(cart) }),
    [actions, cart],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>');
  return ctx;
}
