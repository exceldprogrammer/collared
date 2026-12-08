import { describe, it, expect } from 'vitest';
import { scrub, createLogger } from '../src/utils/logger.js';

describe('log masking', () => {
  it('masks phone numbers, emails and secret keys', () => {
    expect(scrub('call 08012345678 or +2348101234567')).toBe('call 080****5678 or 081****4567');
    expect(scrub('mail ada.obi@example.com')).toBe('mail a***@example.com');
    expect(scrub('key sk_live_abcdef123456 and re_AbCdEf123456789')).toBe(
      'key [redacted] and [redacted]',
    );
    // Order references and amounts are left alone.
    expect(scrub('CLRD-0123456789abcdef paid 1750000')).toBe('CLRD-0123456789abcdef paid 1750000');
  });

  it('logs errors without their database detail (which can hold a whole row)', () => {
    const lines = [];
    const log = createLogger({
      info: (l) => lines.push(l),
      warn: (l) => lines.push(l),
      error: (l) => lines.push(l),
    });
    const err = Object.assign(new Error('insert failed'), {
      code: '23514',
      detail: 'Failing row contains (Ada Obi, 08012345678, ada@example.com, B204)',
    });
    log.error('Order failed:', err, { phone: '08012345678' });
    expect(lines[0]).toContain('insert failed [23514]');
    expect(lines[0]).not.toContain('Failing row');
    expect(lines[0]).not.toContain('B204');
    expect(lines[0]).not.toContain('08012345678');
    expect(lines[0]).toContain('080****5678');
  });
});

describe('access log', () => {
  it('logs the full API path without query strings or bodies', async () => {
    const { default: request } = await import('supertest');
    const { createApp } = await import('../src/app.js');
    const lines = [];
    const log = createLogger({ info: (l) => lines.push(l), warn: () => {}, error: () => {} });
    const app = createApp({ pool: { query: async () => ({ rows: [] }) }, clientOrigin: 'x', log });
    await request(app)
      .post('/api/orders?email=ada@example.com')
      .send({ customer: { phone: '08012345678', room: 'B204' } });
    const line = lines.find((l) => l.includes('POST'));
    expect(line).toMatch(/POST \/api\/orders 400 \d+ms/);
    expect(line).not.toMatch(/ada|0801|B204/);
  });
});
