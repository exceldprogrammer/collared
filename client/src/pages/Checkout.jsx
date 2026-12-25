import { useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { createOrder, fetchCheckoutConfig } from '../lib/api.js';
import { useAsync } from '../lib/useAsync.js';
import { useCartProducts } from '../lib/useCartProducts.js';
import { validateAll, validateField } from '../lib/checkoutValidation.js';
import { formatNaira, shirtCount, DELIVERY_FEE_KOBO } from '../lib/money.js';
import { DELIVERY_TIME, LAST_ORDER_KEY } from '../lib/config.js';
import { Page } from '../components/Page.jsx';
import { BackButton } from '../components/BackButton.jsx';
import { BottomBar } from '../components/BottomBar.jsx';
import { Status } from '../components/Status.jsx';
import buttons from '../components/Buttons.module.css';
import { APP_LABELS } from '../lib/orderMessages.js';
import { useDocumentTitle } from '../lib/useDocumentTitle.js';
import styles from './Checkout.module.css';

const FIELD_ORDER = ['name', 'phone', 'contactHandle', 'email', 'hostel', 'room'];

export default function Checkout() {
  const { cart, rows, loading, error } = useCartProducts();
  const config = useAsync(fetchCheckoutConfig, 'checkout');
  useDocumentTitle('Checkout');

  if (cart.lines.length === 0) return <Navigate to="/cart" replace />;
  if (!loading && !error && rows.some((r) => r.available < r.line.quantity)) {
    // Something sold out since the cart was built: the cart page explains it.
    return <Navigate to="/cart" replace />;
  }

  return (
    <Page>
      <div className={styles.top}>
        <BackButton label="Back to cart" to="/cart" />
      </div>
      <h1 className={styles.title}>Checkout</h1>
      {loading || config.loading ? (
        <Status>Loading…</Status>
      ) : error || config.error ? (
        <Status>Something went wrong. Try again.</Status>
      ) : (
        <CheckoutForm
          rows={rows}
          hostels={config.data.hostels}
          byTransfer={config.data.paymentMethod !== 'paystack'}
        />
      )}
    </Page>
  );
}

function CheckoutForm({ rows, hostels, byTransfer }) {
  const [values, setValues] = useState({
    name: '',
    phone: '',
    contactApp: 'whatsapp',
    contactHandle: '',
    email: '',
    hostel: '',
    room: '',
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const inputs = useRef({});
  const navigate = useNavigate();

  const count = rows.reduce((n, r) => n + r.line.quantity, 0);
  const subtotal = rows.reduce((s, r) => s + r.product.priceKobo * r.line.quantity, 0);
  const total = subtotal + DELIVERY_FEE_KOBO; // display only: the server calculates the real total

  const change = (field) => (e) => {
    const value = e.target.value;
    setValues((v) => ({ ...v, [field]: value }));
    // Once a field has shown an error, re-check it as the customer types.
    if (errors[field]) {
      setErrors((er) => ({
        ...er,
        [field]: validateField(field, value, hostels, values.contactApp) ?? undefined,
      }));
    }
  };

  const chooseApp = (contactApp) => {
    setValues((v) => ({ ...v, contactApp, contactHandle: '' }));
    setErrors((er) => ({ ...er, contactHandle: undefined }));
  };

  const blur = (field) => () => {
    if (!values[field]) return; // don't nag about empty fields until they submit
    setErrors((er) => ({
      ...er,
      [field]: validateField(field, values[field], hostels, values.contactApp) ?? undefined,
    }));
  };

  function focusFirstError(errs) {
    const first = FIELD_ORDER.find((f) => errs[f]);
    if (first) inputs.current[first]?.focus();
  }

  async function submit(e) {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);
    const errs = validateAll(values, hostels);
    setErrors(errs);
    if (Object.keys(errs).length > 0) return focusFirstError(errs);

    setSubmitting(true);
    try {
      // Only product IDs, sizes and quantities are sent. No prices.
      const { status, body } = await createOrder({
        customer: values,
        items: rows.map(({ line }) => ({
          productId: line.productId,
          size: line.size,
          quantity: line.quantity,
        })),
      });

      if (status === 201) {
        sessionStorage.setItem(LAST_ORDER_KEY, body.reference);
        if (body.authorizationUrl?.startsWith('https://checkout.paystack.com/')) {
          window.location.assign(body.authorizationUrl);
        } else {
          // Bank transfer: the order page shows the account to pay into.
          navigate(`/order/${body.reference}`);
        }
        return; // keep the button disabled while the page changes
      }
      if (status === 400 && body.fields && Object.keys(body.fields).length > 0) {
        setErrors(body.fields);
        focusFirstError(body.fields);
      } else if (status === 409) {
        setFormError({ text: body.error, toCart: true });
      } else if (status === 503 && body.error) {
        setFormError({ text: body.error });
      } else {
        setFormError({
          text: `Something went wrong. Try again.${body.requestId ? ` (Ref: ${body.requestId.slice(0, 8)})` : ''}`,
        });
      }
    } catch {
      setFormError({ text: 'Something went wrong. Check your connection and try again.' });
    }
    setSubmitting(false);
  }

  const field = (name, label, props, helper) => {
    const errorId = `${name}-error`;
    const helperId = `${name}-helper`;
    const describedBy = [helper && helperId, errors[name] && errorId].filter(Boolean).join(' ');
    return (
      <>
        <input
          ref={(el) => (inputs.current[name] = el)}
          name={name}
          value={values[name]}
          onChange={change(name)}
          onBlur={blur(name)}
          aria-invalid={errors[name] ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={`${styles.input} ${errors[name] ? styles.invalid : ''}`}
          {...props}
        />
        {helper && (
          <span id={helperId} className={styles.helper}>
            {helper}
          </span>
        )}
        {errors[name] && (
          <span id={errorId} className={styles.error}>
            {errors[name]}
          </span>
        )}
      </>
    );
  };

  return (
    <div className={styles.layout}>
      <form id="checkout-form" className={styles.form} onSubmit={submit} noValidate>
        <fieldset className={`${styles.fieldset} ${styles.details}`}>
          <legend className={styles.legend}>Your details</legend>
          <label className={styles.label}>
            {byTransfer ? 'Name on your bank account' : 'Full name'}
            {field(
              'name',
              'Name',
              {
                type: 'text',
                placeholder: byTransfer ? 'As your bank shows it' : 'e.g. Ada Obi',
                autoComplete: 'name',
                maxLength: 60,
              },
              byTransfer &&
                'This must match the account you send the money from. If the names are different, we can’t confirm your order.',
            )}
          </label>
          <label className={styles.label}>
            Phone number
            {field(
              'phone',
              'Phone number',
              { type: 'tel', placeholder: '080 1234 5678', autoComplete: 'tel', maxLength: 20 },
              'We call this number when we bring your order.',
            )}
          </label>
          <div className={styles.contact} role="radiogroup" aria-labelledby="contact-label">
            <span id="contact-label" className={styles.contactTitle}>
              Where should we message you?
            </span>
            <div className={styles.apps}>
              {Object.entries(APP_LABELS).map(([app, label]) => (
                <label key={app} className={styles.app}>
                  <input
                    type="radio"
                    name="contactApp"
                    value={app}
                    checked={values.contactApp === app}
                    onChange={() => chooseApp(app)}
                  />
                  {label}
                </label>
              ))}
            </div>
            {values.contactApp === 'whatsapp' ? (
              <span className={styles.helper}>On the phone number above.</span>
            ) : (
              <label className={styles.label}>
                {values.contactApp === 'telegram'
                  ? 'Telegram username or number'
                  : 'Snapchat username'}
                {field('contactHandle', 'Contact name', {
                  type: 'text',
                  placeholder:
                    values.contactApp === 'telegram' ? '@ada_obi or 080 1234 5678' : 'ada.obi',
                  autoCapitalize: 'none',
                  autoCorrect: 'off',
                  spellCheck: false,
                  maxLength: 40,
                })}
              </label>
            )}
          </div>
          <label className={styles.label}>
            Email
            {field(
              'email',
              'Email',
              {
                type: 'email',
                placeholder: 'you@example.com',
                autoComplete: 'email',
                maxLength: 254,
              },
              'Your receipt goes here.',
            )}
          </label>
        </fieldset>

        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>Delivery</legend>
          <div className={styles.deliveryRow}>
            <label className={`${styles.label} ${styles.hostel}`}>
              Hostel
              <select
                ref={(el) => (inputs.current.hostel = el)}
                name="hostel"
                value={values.hostel}
                onChange={change('hostel')}
                aria-invalid={errors.hostel ? true : undefined}
                aria-describedby={errors.hostel ? 'hostel-error' : undefined}
                className={`${styles.select} ${errors.hostel ? styles.invalid : ''}`}
              >
                <option value="">Choose hostel</option>
                {hostels.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
              {errors.hostel && (
                <span id="hostel-error" className={styles.error}>
                  {errors.hostel}
                </span>
              )}
            </label>
            <label className={`${styles.label} ${styles.room}`}>
              Room
              {field('room', 'Room', { type: 'text', placeholder: 'e.g. A102', maxLength: 10 })}
            </label>
          </div>
        </fieldset>
      </form>

      <div className={styles.aside}>
        <div className={styles.summary}>
          <span>{shirtCount(count)} and ₦500 delivery</span>
          <span className={styles.summaryTotal}>{formatNaira(total)}</span>
        </div>

        <p className={styles.privacy}>
          Your order comes {DELIVERY_TIME} after we confirm your payment.
        </p>
        <p className={styles.privacy}>
          We use your details only to deliver your order and send your receipt.{' '}
          <Link to="/privacy">Privacy notice</Link>
        </p>

        <BottomBar column className={styles.payBar}>
          {formError && (
            <p className={styles.formError} role="alert">
              {formError.text} {formError.toCart && <Link to="/cart">Go to your cart</Link>}
            </p>
          )}
          <button
            type="submit"
            form="checkout-form"
            className={buttons.primary}
            disabled={submitting}
          >
            {submitting
              ? 'Placing your order…'
              : byTransfer
                ? 'Continue to payment'
                : `Pay ${formatNaira(total)}`}
          </button>
          <span className={styles.secured}>
            {byTransfer
              ? 'Next, we show you the account to transfer to.'
              : 'You pay on Paystack’s secure page, by card, transfer or USSD.'}
          </span>
        </BottomBar>
      </div>
    </div>
  );
}
