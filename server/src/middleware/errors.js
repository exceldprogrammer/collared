export function notFound(req, res) {
  res.status(404).json({ error: 'Not found.', requestId: req.id });
}

/**
 * Last-resort handler: details go to the (masked) server log only; the client
 * gets a generic message plus the request ID to quote.
 */
export function errorHandler(log) {
  // Express recognises error handlers by their four arguments.
  return (err, req, res, _next) => {
    if (res.headersSent) return;
    if (err.type === 'entity.too.large' || err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Invalid request.', requestId: req.id });
    }
    log.error(`[${req.id}] ${req.method} ${req.originalUrl.split('?')[0]} failed:`, err);
    res.status(500).json({ error: 'Something went wrong. Try again.', requestId: req.id });
  };
}
