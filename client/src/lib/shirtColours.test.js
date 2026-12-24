import { describe, it, expect } from 'vitest';
import { COLOURS, hasColour } from './shirtColours.js';

const under = (name) => COLOURS.filter((c) => hasColour(name, c.key)).map((c) => c.key);

describe('shirt colours', () => {
  it('finds the colour in a shirt name', () => {
    expect(under('WHITE SHIRT')).toEqual(['white']);
    expect(under('Burgundy long sleeve')).toEqual(['wine']);
    expect(under('Gray Shirt')).toEqual(['grey']);
    expect(under('Dark Blue Shirt')).toEqual(['dark-blue']);
  });
  it('lists stripes under their colour and under Striped', () => {
    expect(under('Blue Thin Stripe Shirt')).toEqual(['blue', 'striped']);
    expect(under('Green striped shirt')).toEqual(['green', 'striped']);
  });
  it('finds nothing in other names, and everything when no colour is picked', () => {
    expect(under('Greenwich Shirt')).toEqual([]);
    expect(under(undefined)).toEqual([]);
    expect(hasColour('Anything', '')).toBe(true);
  });
});
