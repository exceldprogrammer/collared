// Validates params, query and body with zod schemas. Parsed (clean) values are
// put on req.valid; route handlers must read from there, never from raw input.
export function validate(schemas) {
  return (req, res, next) => {
    req.valid = {};
    for (const part of ['params', 'query', 'body']) {
      if (!schemas[part]) continue;
      const result = schemas[part].safeParse(req[part] ?? {});
      if (!result.success) {
        return res.status(400).json({ error: 'Invalid request.', requestId: req.id });
      }
      req.valid[part] = result.data;
    }
    next();
  };
}
