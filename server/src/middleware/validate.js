import { badRequest } from '../lib/errors.js';

// Validates req[source] against a zod schema and replaces it with the parsed (coerced, trimmed) value.
export function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
      return next(badRequest('Please check the highlighted fields.', details));
    }
    if (source === 'query') req.validQuery = result.data;
    else req[source] = result.data;
    next();
  };
}
