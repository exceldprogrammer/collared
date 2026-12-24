// Client-side checks for a quick, friendly experience. The server repeats every
// check (and is the one that counts); keep these messages identical to the server's.

export const MESSAGES = Object.freeze({
  name: 'Enter the name on your bank account (2 to 60 characters).',
  phone: 'Enter an 11-digit Nigerian phone number, like 08012345678',
  contactHandle: 'Enter the username or number we should message, without spaces.',
  email: 'Enter a valid email address, like you@example.com',
  hostel: 'Choose your hostel.',
  room: 'Enter your room number, like B204 (letters, numbers, spaces or hyphens).',
});

export function normalisePhone(input) {
  let p = String(input ?? '').replace(/[\s-]/g, '');
  if (p.startsWith('+234')) p = `0${p.slice(4)}`;
  return /^0[789][01]\d{8}$/.test(p) ? p : null;
}

/** WhatsApp uses the phone number, so it needs nothing more. */
function validHandle(app, input) {
  if (app !== 'telegram' && app !== 'snapchat') return true;
  const text = String(input ?? '').trim();
  if (app === 'telegram' && normalisePhone(text)) return true;
  const name = text.replace(/^@/, '');
  return (app === 'telegram' ? /^[a-z]\w{4,31}$/i : /^[a-z][a-z0-9._-]{2,14}$/i).test(name);
}

const CHECKS = {
  name: (v) => {
    const n = v.trim().replace(/\s+/g, ' ');
    return n.length >= 2 && n.length <= 60;
  },
  phone: (v) => normalisePhone(v) !== null,
  contactHandle: (v, _hostels, app) => validHandle(app, v),
  email: (v) => v.trim().length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()),
  hostel: (v, hostels) => hostels.includes(v),
  room: (v) => /^[A-Za-z0-9 -]{1,10}$/.test(v.trim()),
};

export function validateField(field, value, hostels = [], app = 'whatsapp') {
  return CHECKS[field](value, hostels, app) ? null : MESSAGES[field];
}

export function validateAll(values, hostels) {
  const errors = {};
  for (const field of Object.keys(CHECKS)) {
    const e = validateField(field, values[field], hostels, values.contactApp);
    if (e) errors[field] = e;
  }
  return errors;
}
