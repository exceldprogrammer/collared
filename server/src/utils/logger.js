// Logger that scrubs personal data and secrets from EVERY line before it is
// written, as a safety net: even if some code accidentally logs a phone number,
// email or key, the log file gets a masked version.
//   08012345678 / +2348012345678 -> 080****5678
//   ada@example.com              -> a***@example.com
//   sk_test_abc..., re_abc...    -> [redacted]
import { maskPhone, maskEmail } from './mask.js';

const PHONE = /(?:\+234|\b0)[789][01]\d{8}\b/g;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const SECRET = /\b(?:sk|pk)_(?:test|live)_[A-Za-z0-9]+|\bre_[A-Za-z0-9_]{8,}/g;

export function scrub(text) {
  return String(text)
    .replace(SECRET, '[redacted]')
    .replace(EMAIL, (e) => maskEmail(e))
    .replace(PHONE, (p) => maskPhone(p.startsWith('+234') ? `0${p.slice(4)}` : p));
}

/**
 * Errors: log the message, code and stack only. Never the whole object:
 * Postgres errors carry a "detail" field that can contain a full row
 * (name, phone, room...).
 */
function describe(value) {
  if (value instanceof Error) {
    const code = value.code ? ` [${value.code}]` : '';
    return `${value.name}: ${value.message}${code}\n${value.stack?.split('\n').slice(1, 6).join('\n') ?? ''}`;
  }
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function createLogger(
  write = { info: console.log, warn: console.warn, error: console.error },
) {
  const line = (level, args) => {
    const text = args.map(describe).join(' ');
    write[level](`${new Date().toISOString()} ${level.toUpperCase()} ${scrub(text)}`);
  };
  return {
    info: (...a) => line('info', a),
    warn: (...a) => line('warn', a),
    error: (...a) => line('error', a),
  };
}
