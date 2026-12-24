import { describe, it, expect } from 'vitest';
import { fitInside } from './photo.js';

describe('fitInside', () => {
  it('shrinks big photos and keeps their shape', () => {
    expect(fitInside(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(fitInside(3000, 4000)).toEqual({ width: 1200, height: 1600 });
  });
  it('leaves small photos alone', () => {
    expect(fitInside(600, 750)).toEqual({ width: 600, height: 750 });
  });
});
