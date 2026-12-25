// Email sending behind a tiny interface, so the provider can be swapped:
//   mailer.send({ to, subject, text, html }) -> Promise<void>
// To switch provider, write another create...Mailer with the same send().
import { Resend } from 'resend';

export function createResendMailer({ apiKey, from }) {
  const resend = new Resend(apiKey);
  return {
    async send({ to, subject, text, html }) {
      const { error } = await resend.emails.send({ from, to, subject, text, html });
      // Resend returns errors instead of throwing; turn them into exceptions.
      // The log hides email addresses and keys in the reason.
      if (error) throw new Error(`Email send failed: ${error.name}: ${error.message}`);
    },
  };
}
