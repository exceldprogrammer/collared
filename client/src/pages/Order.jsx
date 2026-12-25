import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { checkPayment, fetchOrder, reportTransfer } from '../lib/api.js';
import { useCart } from '../lib/cart.jsx';
import { formatNaira } from '../lib/money.js';
import { DELIVERY_TIME, WHATSAPP_URL, LAST_ORDER_KEY } from '../lib/config.js';
import { Page } from '../components/Page.jsx';
import { ChatIcon } from '../components/Icons.jsx';
import { CopyButton } from '../components/CopyButton.jsx';
import { APP_LABELS } from '../lib/orderMessages.js';
import { Status } from '../components/Status.jsx';
import buttons from '../components/Buttons.module.css';
import { useDocumentTitle } from '../lib/useDocumentTitle.js';
import styles from './Order.module.css';

const POLL_MS = 3000;
const GIVE_UP_MS = 60_000;
const CHECK_EVERY = 5; // ask Paystack on the 1st, 6th, 11th… look at an unpaid order
const CHECKING_POLL_MS = 20_000; // a person is checking, so there is no hurry
const DONE = ['paid', 'sent', 'delivered'];

// The customer lands here after checkout. For a bank transfer it shows the account
// to pay into, then waits for the owner to confirm the money arrived. (With Paystack
// the server asks Paystack.) Nothing on this page can mark an order paid.
export default function Order() {
  const { reference } = useParams();
  const cart = useCart();
  const [order, setOrder] = useState(undefined); // undefined = loading, null = not found
  const [failed, setFailed] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [claimed, setClaimed] = useState(false); // pressing the button loads the order again
  const clearedCart = useRef(false);
  useDocumentTitle(order && DONE.includes(order.status) ? 'Order confirmed' : 'Your order');

  useEffect(() => {
    let stopped = false;
    let timer;
    let looks = 0;
    const started = Date.now();

    async function poll() {
      try {
        let o = await fetchOrder(reference);
        if (o?.paymentMethod === 'paystack' && o.status === 'pending_payment') {
          if (looks % CHECK_EVERY === 0) {
            await checkPayment(reference);
            o = await fetchOrder(reference);
          }
          looks += 1;
        }
        if (stopped) return;
        setOrder(o);
        setFailed(false);
        if (o?.status === 'transfer_claimed') {
          timer = setTimeout(poll, CHECKING_POLL_MS);
          return;
        }
        // Waiting for the customer to transfer: nothing will change by itself.
        if (!o || o.transfer || o.status !== 'pending_payment') return;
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
  }, [reference, claimed]);

  // Empty the cart once this browser's order is paid, or reported as paid.
  const paid = order && DONE.includes(order.status);
  const checking = order && !paid && order.transferClaimed && order.status !== 'cancelled';
  useEffect(() => {
    if (!(paid || checking) || clearedCart.current) return;
    if (sessionStorage.getItem(LAST_ORDER_KEY) === reference) {
      clearedCart.current = true;
      cart.clear();
      sessionStorage.removeItem(LAST_ORDER_KEY);
    }
  }, [paid, checking, reference, cart]);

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
  if (checking) return <Checking order={order} />;

  const onClaimed = () => {
    setOrder({ ...order, status: 'transfer_claimed', transferClaimed: true });
    setClaimed(true);
  };
  if (order?.transfer) return <Transfer order={order} onClaimed={onClaimed} />;
  if (order?.status === 'expired') return <Expired order={order} onClaimed={onClaimed} />;

  const notReceived = timedOut || (order && order.status !== 'pending_payment');
  return (
    <Page size="narrow">
      <div className={styles.content}>
        {notReceived ? (
          <>
            <h1 className={styles.title}>Payment not received</h1>
            <p className={styles.text}>
              We haven&apos;t received your payment yet. If you didn&apos;t pay, your shirts are
              still in your cart. If you were charged, message us on WhatsApp with this order
              number.
            </p>
            <Link to="/cart" className={`${buttons.primary} ${styles.linkButton}`}>
              Go to your cart
            </Link>
            <div className={styles.strip}>
              <span>Order number</span>
              <span className={styles.bold}>{reference}</span>
            </div>
            <WhatsAppButton />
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

/** The "I've transferred" button, shared by the transfer and expired screens. */
function ClaimButton({ reference, onClaimed, className = buttons.primary }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function claim() {
    setBusy(true);
    setError(null);
    try {
      await reportTransfer(reference);
      onClaimed();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <button type="button" className={className} disabled={busy} onClick={claim}>
        {busy ? 'Telling us…' : "I've transferred the money"}
      </button>
    </>
  );
}

function Transfer({ order, onClaimed }) {
  const { bankName, accountNumber, accountName } = order.transfer;
  return (
    <Page>
      <div className={styles.transfer}>
        <div>
          <h1 className={styles.title}>Transfer {formatNaira(order.totalKobo)}</h1>
          <p className={styles.text}>
            Send the exact amount from your bank app, then come back here and press the button.
            We&apos;re holding your shirts for 30 minutes.
          </p>

          <dl className={styles.account}>
            <div className={styles.accountRow}>
              <dt>Account number</dt>
              <dd className={styles.accountNumber}>{accountNumber}</dd>
              <CopyButton
                text={accountNumber}
                label="Copy account number"
                className={styles.copy}
              />
            </div>
            <div className={styles.accountRow}>
              <dt>Bank</dt>
              <dd>{bankName}</dd>
            </div>
            <div className={styles.accountRow}>
              <dt>Account name</dt>
              <dd>{accountName}</dd>
            </div>
            <div className={styles.accountRow}>
              <dt>Amount</dt>
              <dd>{formatNaira(order.totalKobo)}</dd>
              <CopyButton
                text={String(order.totalKobo / 100)}
                label="Copy amount"
                className={styles.copy}
              />
            </div>
          </dl>

          <p className={styles.reminder}>
            Send it from an account in the same name you typed at checkout. If the names are
            different, we can&apos;t confirm your order.
          </p>
          <div className={styles.claim}>
            <ClaimButton reference={order.reference} onClaimed={onClaimed} />
          </div>
        </div>
        <OrderSummary order={order} />
      </div>
    </Page>
  );
}

function Checking({ order }) {
  return (
    <Page size="narrow">
      <div className={styles.content}>
        <h1 className={styles.title}>We&apos;re confirming your details</h1>
        <p className={styles.text} role="status">
          Thank you. We&apos;re checking that {formatNaira(order.totalKobo)} came from an account in
          the name you gave us. We&apos;ll message you on{' '}
          {APP_LABELS[order.contactApp] ?? 'WhatsApp'}, then bring your order in {DELIVERY_TIME}.
        </p>
        <OrderSummary order={order} />
        <WhatsAppButton />
        <Link to="/" className={`${buttons.outline} ${styles.homeButton}`}>
          Back to the shop
        </Link>
      </div>
    </Page>
  );
}

function Expired({ order, onClaimed }) {
  if (order.paymentMethod === 'paystack') {
    return (
      <Page size="narrow">
        <div className={styles.content}>
          <h1 className={styles.title}>This order has run out of time</h1>
          <p className={styles.text}>
            We held your shirts for 30 minutes. If you still want them, order again.
          </p>
          <Link to="/cart" className={`${buttons.primary} ${styles.linkButton}`}>
            Go to your cart
          </Link>
          <p className={styles.text}>
            Already charged? Message us with your order number: {order.reference}
          </p>
          <WhatsAppButton />
        </div>
      </Page>
    );
  }
  return (
    <Page size="narrow">
      <div className={styles.content}>
        <h1 className={styles.title}>This order has run out of time</h1>
        <p className={styles.text}>
          We held your shirts for 30 minutes. If you haven&apos;t sent the money, please don&apos;t
          send it now. Order again instead.
        </p>
        <Link to="/cart" className={`${buttons.primary} ${styles.linkButton}`}>
          Go to your cart
        </Link>
        <p className={styles.text}>Already sent it? Tell us and we&apos;ll sort it out.</p>
        <div className={styles.claim}>
          <ClaimButton
            reference={order.reference}
            onClaimed={onClaimed}
            className={buttons.outline}
          />
        </div>
      </div>
    </Page>
  );
}

function WhatsAppButton() {
  if (!WHATSAPP_URL) return null;
  return (
    <a href={WHATSAPP_URL} className={styles.whatsapp} target="_blank" rel="noopener noreferrer">
      <ChatIcon />
      Message us on WhatsApp
    </a>
  );
}

const CONFIRMED_TEXT = {
  paid: [
    'Order confirmed',
    `Thank you! We've received your payment. Your order will come in ${DELIVERY_TIME}.`,
  ],
  sent: ['On its way', 'Your shirts have left and are coming to your room.'],
  delivered: ['Delivered', 'Your shirts have been delivered. Enjoy them!'],
};

function Confirmed({ order }) {
  const [title, text] = CONFIRMED_TEXT[order.status];
  return (
    <Page size="narrow">
      <div className={styles.content}>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.text}>{text}</p>

        <OrderSummary order={order} />

        {order.status !== 'delivered' && (
          <p className={styles.callNote}>We&apos;ll call you on {order.phone} when we arrive.</p>
        )}

        <Link to="/" className={`${buttons.outline} ${styles.homeButton}`}>
          Back to the shop
        </Link>
      </div>
    </Page>
  );
}

function OrderSummary({ order }) {
  return (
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
  );
}
