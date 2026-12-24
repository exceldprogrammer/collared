// Ready-made messages the owner sends about an order, and links that open the
// right chat. Nothing is sent from here: the owner presses send in the app.
import { DELIVERY_TIME } from './config.js';
import { formatNaira } from './money.js';

export const APP_LABELS = Object.freeze({
  whatsapp: 'WhatsApp',
  telegram: 'Telegram',
  snapchat: 'Snapchat',
});

/** "Telegram, ada_obi", or just "WhatsApp". */
export const contactText = ({ contactApp, contactHandle }) =>
  [APP_LABELS[contactApp], contactHandle].filter(Boolean).join(', ');

const itemList = (order) =>
  order.items.map((i) => `${i.quantity} ${i.name} (${i.size})`).join(', ');

/** "Payment received", for the customer. */
export function customerMessage(order) {
  return (
    `Hi ${order.customerName}, we've received your ${formatNaira(order.totalKobo)} for ` +
    `${itemList(order)}. Your order ${order.reference} is confirmed. We'll bring it to ` +
    `${order.hostel}, room ${order.room} in ${DELIVERY_TIME}. – Collared`
  );
}

/** Where to take it, for whoever delivers. */
export function riderMessage(order) {
  return (
    `${order.customerName}, ${order.phone}, ${order.hostel}, room ${order.room}. ` +
    `${itemList(order)}. Already paid. Order ${order.reference}`
  );
}

/** 08012345678 -> 2348012345678 */
const international = (phone) => `234${phone.slice(1)}`;

/** Opens the customer's chat in the app they chose. Only WhatsApp can fill in the message. */
export function chatLink(order, message) {
  const { contactApp: app, contactHandle: handle } = order;
  if (app === 'telegram') {
    return /^0\d{10}$/.test(handle)
      ? `https://t.me/+${international(handle)}`
      : `https://t.me/${encodeURIComponent(handle)}`;
  }
  if (app === 'snapchat') return `https://www.snapchat.com/add/${encodeURIComponent(handle)}`;
  return whatsAppLink(order, message);
}

export const whatsAppLink = (order, message) =>
  `https://wa.me/${international(order.phone)}?text=${encodeURIComponent(message)}`;

export const emailLink = (order, message) =>
  `mailto:${encodeURIComponent(order.email)}?subject=${encodeURIComponent(
    `Your Collared order ${order.reference}`,
  )}&body=${encodeURIComponent(message)}`;
