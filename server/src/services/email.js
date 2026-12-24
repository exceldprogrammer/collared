// Email sending behind a tiny interface, so the provider can be swapped:
//   mailer.send({ to, subject, text, html }) -> Promise<void>
// To switch provider, write another create...Mailer with the same send().
import { Resend } from 'resend';

/** `help` says what to fix, in words the owner can act on. */
export class EmailError extends Error {
  constructor(message, help) {
    super(message);
    this.help = help;
  }
}

/** Resend's reason -> which setting is wrong. */
export function explain(reason) {
  if (/api key/i.test(reason)) {
    return 'RESEND_API_KEY on the server is wrong. Copy the key from Resend again, with no spaces or quotes.';
  }
  if (/only send testing emails/i.test(reason)) {
    return 'OWNER_EMAIL on the server is not the email used to open the Resend account. They must be the same until a domain is verified in Resend.';
  }
  if (/domain|`from`|from field/i.test(reason)) {
    return 'EMAIL_FROM on the server is wrong. Use Collared <onboarding@resend.dev> until a domain is verified in Resend.';
  }
  if (/quota|limit|too many/i.test(reason)) {
    return 'Resend’s sending limit has been reached. Try again later.';
  }
  return 'Resend could not send it. Try again in a minute, then check the server’s logs.';
}

export function createResendMailer({ apiKey, from }) {
  const resend = new Resend(apiKey);
  return {
    async send({ to, subject, text, html }) {
      const { error } = await resend.emails.send({ from, to, subject, text, html });
      // Resend returns errors instead of throwing; turn them into exceptions.
      if (error) {
        const reason = `${error.name ?? 'error'}: ${error.message ?? ''}`;
        throw new EmailError(`Email send failed: ${reason}`, explain(reason));
      }
    },
  };
}
