import { useCart } from './cart.jsx';
import { useAsync } from './useAsync.js';
import { fetchProductsByIds } from './api.js';

// Joins the cart lines with fresh product data (price, name, stock) from the server.
export function useCartProducts() {
  const cart = useCart();
  const ids = [...new Set(cart.lines.map((l) => l.productId))].sort((a, b) => a - b);
  const { data: products, error, loading } = useAsync(() => fetchProductsByIds(ids), ids.join(','));

  const rows = products
    ? cart.lines
        .map((line) => {
          const product = products.find((p) => p.id === line.productId);
          if (!product) return null;
          const available = product.sizes.find((s) => s.size === line.size)?.available ?? 0;
          return { line, product, available };
        })
        .filter(Boolean)
    : [];

  return { cart, products, rows, error, loading };
}
