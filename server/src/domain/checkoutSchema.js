// Validation for the checkout request. The client sends ONLY customer details
// and { productId, size, quantity } lines. Any price or total the client sends
// is silently dropped here (zod strips unknown keys) and never read.
import { z } from 'zod';
import { HOSTELS } from '../config/hostels.js';
import { SIZES, MAX_QUANTITY_PER_LINE } from '../config/constants.js';

export const MESSAGES = Object.freeze({
  name: 'Enter the name on your bank account (2 to 60 characters).',
  phone: 'Enter an 11-digit Nigerian phone number, like 08012345678',
  contactHandle: 'Enter the username or number we should message, without spaces.',
  email: 'Enter a valid email address, like you@example.com',
  hostel: 'Choose your hostel.',
  room: 'Enter your room number, like B204 (letters, numbers, spaces or hyphens).',
});

// Intentional: reject invisible control characters in names.
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/;

/** "+234 801 234 5678" -> "08012345678". Returns null if it is not a valid number. */
export function normalisePhone(input) {
  if (typeof input !== 'string') return null;
  let p = input.replace(/[\s-]/g, '');
  if (p.startsWith('+234')) p = `0${p.slice(4)}`;
  return /^0[789][01]\d{8}$/.test(p) ? p : null;
}

/** Tidies a Telegram or Snapchat handle. Returns null if it can't be one. */
export function normaliseHandle(app, input) {
  const text = String(input ?? '').trim();
  const phone = app === 'telegram' ? normalisePhone(text) : null;
  if (phone) return phone;
  const name = text.replace(/^@/, '');
  const rule = app === 'telegram' ? /^[a-z]\w{4,31}$/i : /^[a-z][a-z0-9._-]{2,14}$/i;
  return rule.test(name) ? name.toLowerCase() : null;
}

const customerFields = z.object({
  name: z
    .string()
    .transform((s) => s.trim().replace(/\s+/g, ' '))
    .pipe(
      z
        .string()
        .min(2)
        .max(60)
        .refine((s) => !CONTROL_CHARS.test(s)),
    ),
  phone: z
    .string()
    .max(30)
    .transform((s, ctx) => {
      const p = normalisePhone(s);
      if (!p) ctx.addIssue({ code: 'custom', message: MESSAGES.phone });
      return p ?? z.NEVER;
    }),
  contactApp: z.enum(['whatsapp', 'telegram', 'snapchat']).default('whatsapp'),
  contactHandle: z.string().max(40).nullish(), // checked below, with the app
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  hostel: z.string().refine((h) => HOSTELS.includes(h)),
  room: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9 -]{1,10}$/)
    .transform((s) => s.toUpperCase()), // a102 -> A102, so rooms read the same everywhere
});

// WhatsApp uses the phone number, so only the other apps have a handle.
const customerSchema = customerFields.transform((c, ctx) => {
  if (c.contactApp === 'whatsapp') return { ...c, contactHandle: null };
  const contactHandle = normaliseHandle(c.contactApp, c.contactHandle);
  if (!contactHandle) {
    ctx.addIssue({ code: 'custom', path: ['contactHandle'], message: MESSAGES.contactHandle });
    return z.NEVER;
  }
  return { ...c, contactHandle };
});

const lineSchema = z.object({
  productId: z.number().int().positive().max(2147483647),
  size: z.enum(SIZES),
  quantity: z.number().int().min(1).max(MAX_QUANTITY_PER_LINE),
});

// Duplicate lines (same product and size) are merged; the merged quantity
// must still be 5 or fewer.
const itemsSchema = z
  .array(lineSchema)
  .min(1)
  .max(20)
  .transform((lines) => {
    const merged = new Map();
    for (const l of lines) {
      const key = `${l.productId}:${l.size}`;
      const prev = merged.get(key);
      merged.set(key, { ...l, quantity: (prev?.quantity ?? 0) + l.quantity });
    }
    return [...merged.values()];
  })
  .refine((lines) => lines.every((l) => l.quantity <= MAX_QUANTITY_PER_LINE));

export const checkoutSchema = z.object({
  customer: customerSchema,
  items: itemsSchema,
});

/** Map zod issues to { field: plain-words message } for the checkout form. */
export function fieldErrors(zodError) {
  const fields = {};
  for (const issue of zodError.issues) {
    if (issue.path[0] === 'customer' && issue.path[1] in MESSAGES) {
      fields[issue.path[1]] = MESSAGES[issue.path[1]];
    }
  }
  return fields;
}
