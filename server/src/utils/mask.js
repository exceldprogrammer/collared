// Masking helpers for logs. Never log full phone numbers, emails or rooms.
export function maskPhone(p) {
  if (typeof p !== 'string' || p.length < 7) return '***';
  return `${p.slice(0, 3)}****${p.slice(-4)}`;
}

export function maskEmail(e) {
  if (typeof e !== 'string' || !e.includes('@')) return '***';
  const [user, domain] = e.split('@');
  return `${user.slice(0, 1)}***@${domain}`;
}
