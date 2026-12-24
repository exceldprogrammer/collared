import { Page } from '../components/Page.jsx';
import { BackButton } from '../components/BackButton.jsx';
import { useDocumentTitle } from '../lib/useDocumentTitle.js';
import styles from './Privacy.module.css';

export default function Privacy() {
  useDocumentTitle('Privacy');
  return (
    <Page size="narrow">
      <div className={styles.top}>
        <BackButton to="/" />
      </div>
      <h1 className={styles.title}>Privacy</h1>
      <div className={styles.body}>
        <p>We use your details only to deliver your order and send your receipt.</p>
        <p>
          When you order, we keep your name, phone number, Telegram or Snapchat name (if you choose
          one), email, hostel, room number and the shirts you bought. The rider uses your phone
          number to call you on arrival, and we email your receipt.
        </p>
        <p>
          You pay by bank transfer, so we never ask for your card details, PIN or password. We use
          the name on your bank account to match your transfer to your order. We don&apos;t create
          accounts, and we don&apos;t share your details with anyone else.
        </p>
        <p>To have your details deleted, message us on WhatsApp with your order number.</p>
      </div>
    </Page>
  );
}
