// Order emails. These must NEVER block or break the payment flow: callers fire
// them without awaiting, and every failure is caught and logged here.
import { DELIVERY_TIME } from '../config/constants.js';
import { getOrderForEmail } from '../repos/orderEmails.js';

const naira = (kobo) =>
  `₦${(kobo / 100).toLocaleString('en-NG', { minimumFractionDigits: kobo % 100 ? 2 : 0 })}`;

// Customer-typed values (name, hostel, room) are escaped before going into HTML.
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

const APPS = { whatsapp: 'WhatsApp', telegram: 'Telegram', snapchat: 'Snapchat' };
const contactText = (order) =>
  [APPS[order.contactApp], order.contactHandle].filter(Boolean).join(', ');

function itemLines(order) {
  return order.items.map(
    (i) => `${i.name}, size ${i.size} × ${i.quantity}: ${naira(i.unitPriceKobo * i.quantity)}`,
  );
}

function htmlPage(title, paragraphs, lines) {
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#FFF6F9;color:#3D0F24;font-family:Arial,sans-serif">
<h1 style="margin:0 0 12px;font-size:26px">${esc(title)}</h1>
${paragraphs.map((p) => `<p style="margin:0 0 12px;font-size:15px;line-height:22px">${esc(p)}</p>`).join('\n')}
<div style="padding:14px 16px;border-radius:14px;background:#FFDCE8;font-size:15px;line-height:24px">
${lines.map((l) => esc(l)).join('<br>')}
</div>
</body></html>`;
}

export function customerEmail(order) {
  const lines = [
    `Order number: ${order.reference}`,
    ...itemLines(order),
    `Delivery to your hostel room: ${naira(order.deliveryKobo)}`,
    `Total paid: ${naira(order.totalKobo)}`,
    `Deliver to: ${order.hostel}, room ${order.room}`,
  ];
  const intro = [`Hi ${order.name}, thank you for your order.`];
  const outro = `It will come in ${DELIVERY_TIME}. We'll call you on ${order.phone} when we arrive.`;
  return {
    to: order.email,
    subject: `Your Collared order ${order.reference}`,
    text: [...intro, '', ...lines, '', outro].join('\n'),
    html: htmlPage('Order confirmed', [...intro, outro], lines),
  };
}

/** Sent when the owner marks the order as sent. */
export function orderSentEmail(order) {
  const intro = [`Hi ${order.name}, your order is on its way.`];
  const outro = `We'll call you on ${order.phone} when we arrive.`;
  const lines = [
    `Order number: ${order.reference}`,
    ...itemLines(order),
    `Deliver to: ${order.hostel}, room ${order.room}`,
  ];
  return {
    to: order.email,
    subject: `Your Collared order ${order.reference} is on its way`,
    text: [...intro, '', ...lines, '', outro].join('\n'),
    html: htmlPage('Your order is on its way', [...intro, outro], lines),
  };
}

export function ownerEmail(order, to, adminUrl) {
  const lines = [
    `Order: ${order.reference}`,
    `Customer: ${order.name}`,
    `Phone: ${order.phone}`,
    `Message them on: ${contactText(order)}`,
    `Deliver to: ${order.hostel}, room ${order.room}`,
    ...itemLines(order),
    `Total paid: ${naira(order.totalKobo)}`,
    `Open it: ${adminUrl}/${order.id}`,
  ];
  return {
    to,
    subject: `New paid order ${order.reference}: ${order.hostel}, room ${order.room}`,
    text: lines.join('\n'),
    html: htmlPage('New paid order', ['Deliver this order:'], lines),
  };
}

/** Sent when a customer presses "I've transferred the money". */
export function transferClaimedEmail(order, { to, adminUrl, stockGone }) {
  const intro = [
    `Look for ${naira(order.totalKobo)} from "${order.name}" in your account.`,
    'If the money came from a different name, contact them before you confirm it.',
    'Do not deliver until you have seen the money. Then open the order and press "Confirm payment".',
  ];
  if (stockGone) {
    intro.push('Careful: these shirts sold out before they paid. Restock or refund the customer.');
  }
  const lines = [
    `Amount: ${naira(order.totalKobo)}`,
    `Name on bank account: ${order.name}`,
    `Phone: ${order.phone}`,
    `Message them on: ${contactText(order)}`,
    `Email: ${order.email}`,
    `Deliver to: ${order.hostel}, room ${order.room}`,
    ...itemLines(order),
    `Order: ${order.reference}`,
    `Open it: ${adminUrl}/${order.id}`,
  ];
  return {
    to,
    subject: `Check your account: ${naira(order.totalKobo)} from ${order.name}`,
    text: [...intro, '', ...lines].join('\n'),
    html: htmlPage('A customer says they have paid', intro, lines),
  };
}

export function createNotifier({ pool, mailer, ownerAddress, adminUrl, log }) {
  async function safeSend(label, msg) {
    try {
      await mailer.send(msg);
      log.info(`Sent ${label} email`);
    } catch (err) {
      log.error(`Could not send ${label} email:`, err.message);
    }
  }

  return {
    /** Fire-and-forget: returns a promise for tests, but nothing awaits it in the payment path. */
    async orderPaid(reference) {
      try {
        const order = await getOrderForEmail(pool, reference);
        if (!order) return;
        await Promise.all([
          safeSend(`receipt for ${reference}`, customerEmail(order)),
          safeSend(`owner notice for ${reference}`, ownerEmail(order, ownerAddress, adminUrl)),
        ]);
      } catch (err) {
        log.error(`Order emails for ${reference} failed:`, err.message);
      }
    },

    /** Bank transfer: ask the owner to check the account. */
    async transferClaimed(reference, { stockGone = false } = {}) {
      try {
        const order = await getOrderForEmail(pool, reference);
        if (!order) return;
        const msg = transferClaimedEmail(order, { to: ownerAddress, adminUrl, stockGone });
        await safeSend(`transfer notice for ${reference}`, msg);
      } catch (err) {
        log.error(`Transfer email for ${reference} failed:`, err.message);
      }
    },

    /** The owner confirmed the money arrived: send the customer their receipt. */
    async transferConfirmed(reference) {
      try {
        const order = await getOrderForEmail(pool, reference);
        if (order) await safeSend(`receipt for ${reference}`, customerEmail(order));
      } catch (err) {
        log.error(`Receipt for ${reference} failed:`, err.message);
      }
    },

    async orderSent(reference) {
      try {
        const order = await getOrderForEmail(pool, reference);
        if (order) await safeSend(`on-its-way notice for ${reference}`, orderSentEmail(order));
      } catch (err) {
        log.error(`Sent email for ${reference} failed:`, err.message);
      }
    },

    /** Unlike the others this throws, so admin can show what went wrong. */
    async sendTest() {
      const intro = ['Order emails from your shop are working. There is nothing to do.'];
      await mailer.send({
        to: ownerAddress,
        subject: 'Test email from Collared',
        text: intro[0],
        html: htmlPage('It works', intro, ['Sent from the admin page.']),
      });
      return { to: ownerAddress };
    },

    /** Alerts the owner to a paid order that needs a manual refund or restock. */
    async needsAttention(reference, reason) {
      await safeSend(`attention notice for ${reference}`, {
        to: ownerAddress,
        subject: `ACTION NEEDED: order ${reference}`,
        text: `Order ${reference} needs your attention.\n\n${reason}\n\nCheck it in the admin page and Paystack dashboard.`,
        html: htmlPage(
          'Action needed',
          [`Order ${reference} needs your attention.`, reason],
          ['Check it in the admin page and Paystack dashboard.'],
        ),
      });
    },
  };
}

export const noopNotifier = Object.freeze({
  async orderPaid() {},
  async transferClaimed() {},
  async transferConfirmed() {},
  async orderSent() {},
  async needsAttention() {},
  async sendTest() {
    throw new Error('Email is not set up');
  },
});
