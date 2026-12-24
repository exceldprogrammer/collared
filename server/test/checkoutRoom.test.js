import { describe, expect, it } from 'vitest';
import { checkoutSchema } from '../src/domain/checkoutSchema.js';
import { HOSTELS } from '../src/config/hostels.js';

const parse = (hostel, room) =>
  checkoutSchema.safeParse({
    customer: { name: 'Ada Test', phone: '08012345678', email: 'ada@example.com', hostel, room },
    items: [{ productId: 1, size: 'M', quantity: 1 }],
  });

describe('hall and room', () => {
  it('accepts every hall and tidies the room to capitals', () => {
    for (const hall of HOSTELS) expect(parse(hall, ' a102 ').data.customer.room).toBe('A102');
    expect(parse(HOSTELS[0], 'G403').data.customer.room).toBe('G403');
  });

  it('refuses unknown halls and empty rooms', () => {
    expect(parse('Example Hall A', 'A102').success).toBe(false);
    expect(parse(HOSTELS[0], ' ').success).toBe(false);
  });
});
