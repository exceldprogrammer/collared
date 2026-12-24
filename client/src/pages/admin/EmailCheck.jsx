import { useState } from 'react';
import * as api from '../../lib/adminApi.js';
import { useAdmin } from '../../lib/adminAuth.jsx';
import styles from './admin.module.css';

/** Lets the owner check that order emails reach them, and shows why if they don't. */
export function EmailCheck() {
  const { sessionEnded } = useAdmin();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // { ok, text }

  async function send() {
    setBusy(true);
    setResult(null);
    try {
      const { to } = await api.sendTestEmail();
      setResult({ ok: true, text: `Sent to ${to}. Check the inbox, then the spam folder.` });
    } catch (err) {
      if (err instanceof api.AuthError) sessionEnded();
      else setResult({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.column}>
      <h2 className={styles.h2}>Order emails</h2>
      <p className={styles.muted} style={{ margin: 0 }}>
        You get an email when a customer says they have paid.
      </p>
      <button type="button" className={styles.iconButton} disabled={busy} onClick={send}>
        {busy ? 'Sending…' : 'Send a test email'}
      </button>
      <div role="status">
        {result && <p className={result.ok ? styles.success : styles.error}>{result.text}</p>}
      </div>
    </section>
  );
}
