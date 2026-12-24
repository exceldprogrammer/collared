import { CopyButton } from '../../components/CopyButton.jsx';
import buttons from '../../components/Buttons.module.css';
import {
  APP_LABELS,
  chatLink,
  customerMessage,
  emailLink,
  riderMessage,
  whatsAppLink,
} from '../../lib/orderMessages.js';
import styles from './admin.module.css';

/** For a paid order: the message for the customer, and the details for the rider. */
export function OrderMessages({ order }) {
  const message = customerMessage(order);
  const app = order.contactApp;
  const label = APP_LABELS[app];

  // Only WhatsApp can be opened with the message typed in, so copy it for the others.
  function openChat() {
    if (app !== 'whatsapp') navigator.clipboard?.writeText(message).catch(() => {});
  }

  return (
    <div className={styles.split}>
      <section className={styles.column}>
        <h2 className={styles.h2}>Tell the customer</h2>
        <p className={`${styles.strip} ${styles.message}`}>{message}</p>
        <a
          href={chatLink(order, message)}
          target="_blank"
          rel="noopener noreferrer"
          className={`${buttons.primary} ${styles.sendLink}`}
          onClick={openChat}
        >
          {app === 'whatsapp' ? 'Send on WhatsApp' : `Copy and open ${label}`}
        </a>
        <p className={styles.muted} style={{ margin: 0 }}>
          {app === 'whatsapp'
            ? 'They chose WhatsApp. The message is already typed: just press send.'
            : `They chose ${label}: ${order.contactHandle}. Paste the message in the chat.`}
        </p>
        <div className={styles.messageActions}>
          <CopyButton text={message} label="Copy the message" className={styles.iconButton}>
            Copy
          </CopyButton>
          <a href={emailLink(order, message)} className={styles.iconButton}>
            Email
          </a>
          {app !== 'whatsapp' && (
            <a
              href={whatsAppLink(order, message)}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.iconButton}
            >
              WhatsApp
            </a>
          )}
        </div>
      </section>
      <section className={styles.column}>
        <h2 className={styles.h2}>For the person delivering</h2>
        <p className={`${styles.strip} ${styles.message}`}>{riderMessage(order)}</p>
        <CopyButton
          text={riderMessage(order)}
          label="Copy delivery details"
          className={buttons.outline}
        >
          Copy delivery details
        </CopyButton>
      </section>
    </div>
  );
}
