import crypto from 'node:crypto';

// Gives every request an ID. It is returned to the client with generic errors so
// a customer can quote it, and it appears in server logs next to the full details.
export function requestId(req, res, next) {
  req.id = crypto.randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
}
