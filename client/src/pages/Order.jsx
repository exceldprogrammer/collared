import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { fetchOrder } from '../lib/api.js';
import { useCart } from '../lib/cart.jsx';
import { formatNaira } from '../lib/money.js';
import { WHATSAPP_URL, LAST_ORDER_KEY } from '../lib/config.js';
import { Page } from '../components/Page.jsx';
import { ChatIcon } from '../components/Icons.jsx';
import { Status } from '../components/Status.jsx';
import buttons from '../components/Buttons.module.css';
import { useDocumentTitle } from '../lib/useDocumentTitle.js';
import styles from './Order.module.css';

const POLL_MS = 3000;
const GIVE_UP_MS = 60_000;
const DONE = ['paid', 'delivered'];

// Paystack sends the customer here after paying. This page only READS the
// order status; the order is marked paid by the server's webhook handler.
export default function Order() {
  const { reference } = useParams();
  const cart = useCart();
  const [order, setOrder] = useState(undefined); // undefined = loading, null = not found
  const [failed, setFailed] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const clearedCart = useRef(false);
  useDocumentTitle(order && DONE.includes(order.status) ? 'Order confirmed' : 'Your order');

  useEffect(() => {
    let stopped = false;
    let timer;
    const started = Date.now();

    async function poll() {
      try {
        const o = await fetchOrder(reference);
        if (stopped) return;
        setOrder(o);
        if (!o || DONE.includes(o.status) || o.status !== 'pending_payment') return;
      } catch {
        if (stopped) return;
        setFailed(true);
      }
      if (Date.now() - started >= GIVE_UP_MS) {
        setTimedOut(true);
        return;
      }
      timer = setTimeout(poll, POLL_MS);
    }

    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [reference]);

  // Empty the cart once this browser's order is confirmed as paid.
  const paid = order && DONE.includes(order.status);
  useEffect(() => {
    if (!paid || clearedCart.current) return;
    if (sessionStorage.getItem(LAST_ORDER_KEY) === reference) {
      clearedCart.current = true;
      cart.clear();
      sessionStorage.removeItem(LAST_ORDER_KEY);
    }
  }, [paid, reference, cart]);

  if (order === undefined && !failed) {
    return (
      <Page size="narrow">
        <Status>Loading…</Status>
      </Page>
    );
  }

  if (order === null) {
    return (
      <Page size="narrow">
        <Status>
          We couldn&apos;t find that order. <Link to="/">Go to the home page</Link>
        </Status>
      </Page>
    );
  }

  if (paid) return <Confirmed order={order} />;

  const notReceived = timedOut || (order && order.status !== 'pending_payment');
  return (
    <Page size="narrow">
      <div className={styles.content}>
        {notReceived ? (
          <>
            <h1 className={styles.title}>Payment not received</h1>
            <p className={styles.text}>
              We haven&apos;t received your payment yet. If you were charged, message us on WhatsApp
              with this order number.
            </p>
            <div className={styles.strip}>
              <span>Order number</span>
              <span className={styles.bold}>{reference}</span>
            </div>
            {WHATSAPP_URL && (
              <a
                href={WHATSAPP_URL}
                className={styles.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ChatIcon />
                Message us on WhatsApp
              </a>
            )}
            <Link to="/" className={`${buttons.outline} ${styles.homeButton}`}>
              Back to the shop
            </Link>
          </>
        ) : (
          <>
            <h1 className={styles.title} aria-live="polite">
              Confirming your payment…
            </h1>
            <p className={styles.text}>
              This usually takes a few seconds. Please keep this page open.
            </p>
          </>
        )}
      </div>
    </Page>
  );
}

function Confirmed({ order }) {
  return (
    <Page size="narrow">
      <div className={styles.content}>
        <h1 className={styles.title}>Order confirmed</h1>
        <p className={styles.text}>Thank you! Your receipt is on its way to your email.</p>

        <div className={`${styles.strip} ${styles.stripColumn}`}>
          <div className={styles.row}>
            <span>Order number</span>
            <span className={styles.bold}>{order.reference}</span>
          </div>
          <div className={styles.divider} />
          {order.items.map((it) => (
            <div key={`${it.name}-${it.size}`} className={styles.row}>
              <span>
                {it.name}, size {it.size} × {it.quantity}
              </span>
              <span>{formatNaira(it.unitPriceKobo * it.quantity)}</span>
            </div>
          ))}
          <div className={styles.row}>
            <span>Delivery to your hostel room</span>
            <span>{formatNaira(order.deliveryKobo)}</span>
          </div>
          <div className={styles.row}>
            <span className={styles.bold}>Total</span>
            <span className={styles.bold}>{formatNaira(order.totalKobo)}</span>
          </div>
          <div className={styles.divider} />
          <div className={styles.row}>
            <span>Deliver to</span>
            <span className={styles.bold}>
              {order.hostel}, room {order.room}
            </span>
          </div>
        </div>

        <p className={styles.callNote}>We&apos;ll call you on {order.phone} when we arrive.</p>

        <Link to="/" className={`${buttons.outline} ${styles.homeButton}`}>
          Back to the shop
        </Link>
      </div>
    </Page>
  );
}
