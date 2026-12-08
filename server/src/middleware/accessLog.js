// One line per API request: method, path, status, time and request ID.
// No query strings, headers or bodies (checkout bodies hold personal data).
export function accessLog(log) {
  return (req, res, next) => {
    const start = process.hrtime.bigint();
    res.on('finish', () => {
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      const path = req.originalUrl.split('?')[0]; // no query strings in logs
      log.info(`[${req.id}] ${req.method} ${path} ${res.statusCode} ${ms.toFixed(0)}ms`);
    });
    next();
  };
}
