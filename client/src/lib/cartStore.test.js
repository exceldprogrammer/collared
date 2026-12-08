import { describe, it, expect } from 'vitest';
import { parseCart, addOne, setQuantity, removeLine, totalQuantity } from './cartStore.js';
import { formatNaira } from './money.js';

describe('parseCart', () => {
  it('returns [] for junk', () => {
    expect(parseCart(null)).toEqual([]);
    expect(parseCart('not json')).toEqual([]);
    expect(parseCart('{"a":1}')).toEqual([]);
  });

  it('drops malformed lines and strips extra fields such as prices', () => {
    const raw = JSON.stringify([
      { productId: 1, size: 'M', quantity: 2, price: 1 },
      { productId: 2, size: 'XXXL', quantity: 1 },
      { productId: 3, size: 'S', quantity: 9 },
      { productId: '4', size: 'S', quantity: 1 },
    ]);
    expect(parseCart(raw)).toEqual([{ productId: 1, size: 'M', quantity: 2 }]);
  });

  it('merges duplicate lines and caps at 5', () => {
    const raw = JSON.stringify([
      { productId: 1, size: 'M', quantity: 4 },
      { productId: 1, size: 'M', quantity: 3 },
    ]);
    expect(parseCart(raw)).toEqual([{ productId: 1, size: 'M', quantity: 5 }]);
  });
});

describe('cart updates', () => {
  it('addOne respects stock and the 5-per-line limit', () => {
    let { cart, added } = addOne([], 1, 'M', 2);
    expect(added).toBe(true);
    ({ cart } = addOne(cart, 1, 'M', 2));
    ({ cart, added } = addOne(cart, 1, 'M', 2));
    expect(added).toBe(false);
    expect(cart).toEqual([{ productId: 1, size: 'M', quantity: 2 }]);

    let c = [{ productId: 2, size: 'L', quantity: 5 }];
    expect(addOne(c, 2, 'L', 50).added).toBe(false);
    expect(addOne([], 3, 'S', 0).added).toBe(false);
  });

  it('setQuantity clamps, removeLine removes, totalQuantity sums', () => {
    let cart = [
      { productId: 1, size: 'M', quantity: 1 },
      { productId: 2, size: 'L', quantity: 2 },
    ];
    expect(setQuantity(cart, 1, 'M', 99)[0].quantity).toBe(5);
    expect(setQuantity(cart, 1, 'M', 0)[0].quantity).toBe(1);
    cart = removeLine(cart, 1, 'M');
    expect(cart).toEqual([{ productId: 2, size: 'L', quantity: 2 }]);
    expect(totalQuantity(cart)).toBe(2);
  });
});

describe('formatNaira', () => {
  it('formats kobo as naira', () => {
    expect(formatNaira(850000)).toBe('₦8,500');
    expect(formatNaira(50000)).toBe('₦500');
    expect(formatNaira(1050)).toBe('₦10.50');
  });
});
