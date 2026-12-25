const word = (w) => new RegExp(`\\b(${w})\\b`, 'i');
const DARK_BLUE = word('dark blue|navy( blue)?');
const BLUE = word('blue');
const PINK = word('pink');
const STRIPED = word('stripes?|striped|stripped');

// The colours to browse by. Striped shirts are also listed under their colour.
export const COLOURS = Object.freeze([
  { key: 'white', label: 'White', is: (n) => word('white').test(n) },
  { key: 'blue', label: 'Blue', is: (n) => BLUE.test(n) && !DARK_BLUE.test(n) },
  { key: 'dark-blue', label: 'Dark blue', is: (n) => DARK_BLUE.test(n) },
  { key: 'pink', label: 'Pink', is: (n) => PINK.test(n) },
  { key: 'green', label: 'Green', is: (n) => word('green').test(n) },
  { key: 'grey', label: 'Grey', is: (n) => word('gr[ea]y').test(n) },
  { key: 'black', label: 'Black', is: (n) => word('black').test(n) },
  { key: 'wine', label: 'Burgundy', is: (n) => word('wine|burgundy|maroon').test(n) },
  { key: 'striped', label: 'Striped', is: (n) => STRIPED.test(n) },
]);

/** Does this shirt belong under the colour `key` ("" means every colour)? */
export const hasColour = (name, key) =>
  !key || (COLOURS.find((c) => c.key === key)?.is(name ?? '') ?? false);
