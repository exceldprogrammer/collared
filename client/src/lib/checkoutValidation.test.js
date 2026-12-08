import { describe, it, expect } from 'vitest';
import { normalisePhone, validateAll, MESSAGES } from './checkoutValidation.js';

describe('checkout validation', () => {
  it('normalises Nigerian phone numbers', () => {
    expect(normalisePhone('080 1234 5678')).toBe('08012345678');
    expect(normalisePhone('+2348012345678')).toBe('08012345678');
    expect(normalisePhone('0601234567')).toBeNull();
    expect(normalisePhone('08212345678')).toBeNull();
  });

  it('reports each bad field in plain words', () => {
    const errors = validateAll(
      { name: 'A', phone: '123', email: 'nope', hostel: '', room: 'B2<0' },
      ['Hall A'],
    );
    expect(errors).toEqual(MESSAGES);
    expect(
      validateAll(
        { name: 'Ada Obi', phone: '08012345678', email: 'a@b.co', hostel: 'Hall A', room: 'B204' },
        ['Hall A'],
      ),
    ).toEqual({});
  });
});
