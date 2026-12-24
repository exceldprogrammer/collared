import { describe, it, expect } from 'vitest';
import { chatLink, customerMessage, emailLink, riderMessage } from './orderMessages.js';

const order = {
  reference: 'CLRD-1',
  customerName: 'Ada Obi',
  phone: '08012345678',
  email: 'ada@example.com',
  hostel: 'John Hall',
  room: 'A102',
  totalKobo: 1750000,
  contactApp: 'whatsapp',
  contactHandle: null,
  items: [
    { name: 'White Shirt', size: 'M', quantity: 1 },
    { name: 'Pink Shirt', size: 'L', quantity: 1 },
  ],
};

describe('order messages', () => {
  it('tells the customer what was paid for and when it comes', () => {
    expect(customerMessage(order)).toBe(
      "Hi Ada Obi, we've received your ₦17,500 for 1 White Shirt (M), 1 Pink Shirt (L). Your order CLRD-1 is confirmed. We'll bring it to John Hall, room A102 in 1 to 3 days. – Collared",
    );
  });

  it('tells the rider who, where and that it is paid', () => {
    expect(riderMessage(order)).toBe(
      'Ada Obi, 08012345678, John Hall, room A102. 1 White Shirt (M), 1 Pink Shirt (L). Already paid. Order CLRD-1',
    );
  });

  it('opens the chat the customer chose', () => {
    expect(chatLink(order, 'Hi & bye')).toBe('https://wa.me/2348012345678?text=Hi%20%26%20bye');
    const on = (contactApp, contactHandle) => chatLink({ ...order, contactApp, contactHandle }, '');
    expect(on('telegram', 'ada_obi')).toBe('https://t.me/ada_obi');
    expect(on('telegram', '08087654321')).toBe('https://t.me/+2348087654321');
    expect(on('snapchat', 'ada.obi')).toBe('https://www.snapchat.com/add/ada.obi');
    expect(emailLink(order, 'a b')).toContain('mailto:ada%40example.com?subject=');
  });
});
