import { describe, it, expect } from 'vitest';
import { normalisePhone, validateAll, validateField, MESSAGES } from './checkoutValidation.js';

describe('checkout validation', () => {
  it('normalises Nigerian phone numbers', () => {
    expect(normalisePhone('080 1234 5678')).toBe('08012345678');
    expect(normalisePhone('+2348012345678')).toBe('08012345678');
    expect(normalisePhone('0601234567')).toBeNull();
    expect(normalisePhone('08212345678')).toBeNull();
  });

  it('checks the Telegram or Snapchat name, and asks for nothing on WhatsApp', () => {
    const check = (app, v) => validateField('contactHandle', v, [], app);
    expect(check('whatsapp', '')).toBeNull();
    for (const ok of ['@Ada_Obi', 'ada_obi', '08012345678', '+234 801 234 5678']) {
      expect(check('telegram', ok)).toBeNull();
    }
    expect(check('snapchat', '@ada.obi')).toBeNull();
    for (const [app, bad] of [
      ['telegram', ''],
      ['telegram', 'two words'],
      ['telegram', '12345'],
      ['snapchat', ''],
      ['snapchat', '08012345678'],
    ]) {
      expect(check(app, bad)).toBe(MESSAGES.contactHandle);
    }
  });

  it('reports each bad field in plain words', () => {
    const errors = validateAll(
      {
        name: 'A',
        phone: '123',
        contactApp: 'telegram',
        contactHandle: 'a b',
        email: 'nope',
        hostel: '',
        room: 'B2<0',
      },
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
