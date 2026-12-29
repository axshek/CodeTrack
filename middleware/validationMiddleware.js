// Routes run these express-validator chains before controllers. Only explicitly
// allowed fields reach the database, even when callers bypass the HTML form.
import { body, param, query, validationResult, checkExact } from 'express-validator';
import { difficulties, statuses, platforms, topics } from '../public/js/options.js';

const enums = { topic: topics, status: statuses, platform: platforms, difficulty: difficulties };

// Convert validation errors to a short message without echoing submitted values.
export function validate(req, res, next) {
  const [first] = validationResult(req).array();
  if (first) {
    const field = first.path || 'request fields';
    return res.status(400).json({ error: first.msg === 'Invalid value' ? `Invalid ${field}.` : first.msg });
  }
  next();
}

export const credentials = [
  body('email').isString().bail().trim().isLength({ max: 254 }).isEmail().toLowerCase(),
  body('password').isString().bail().isLength({ min: 8 }).custom(value => Buffer.byteLength(value) <= 72)
    .withMessage('Password must fit in 72 bytes.')
];
export const nameRule = body('name').isString().bail().trim().isLength({ min: 1, max: 60 });
export const idRule = param('id').isMongoId();

// POST needs title, topic and difficulty. PATCH can change a single field.
export function problemRules(partial = false) {
  const required = partial ? [] : ['title', 'topic', 'difficulty'];
  const rules = [
    (req, res, next) => {
      if (!req.body || Array.isArray(req.body) || !Object.keys(req.body).length) {
        return res.status(400).json({ error: 'Provide at least one field.' });
      }
      next();
    },
    body('bookmarked').optional().isBoolean({ strict: true }),
    body('revisionDate').optional({ values: 'null' }).isString().bail()
      .matches(/^\d{4}-\d{2}-\d{2}$/).isISO8601({ strict: true })
  ];
  const limits = { title: 150, subtopic: 100, notes: 10000, description: 5000, timeComplexity: 100, spaceComplexity: 100 };
  for (const [key, max] of Object.entries(limits)) {
    const rule = body(key).isString().bail().trim().isLength({ min: key === 'title' ? 1 : 0, max });
    rules.push(required.includes(key) ? rule : rule.optional());
  }
  for (const [key, values] of Object.entries(enums)) {
    const rule = body(key).isString().bail().isIn(values);
    rules.push(required.includes(key) ? rule : rule.optional());
  }
  for (const key of ['problemLink', 'solutionLink']) {
    rules.push(body(key).optional().isString().bail().trim().isLength({ max: 2048 })
      .if(value => value !== '').isURL({ protocols: ['https', 'http'], require_protocol: true, disallow_auth: true }));
  }
  return [...rules, checkExact([], { locations: ['body'] }), validate];
}

export const listRules = [
  ...Object.entries(enums).map(([key, values]) => query(key).optional().isString().bail().isIn(values)),
  query('search').optional().isString().bail().trim().isLength({ max: 150 }),
  query('bookmarked').optional().isString().bail().isIn(['true', 'false']),
  query('sort').optional().isString().bail().isIn(['newest', 'oldest', 'difficulty']),
  query('page').optional().isString().bail().isInt({ min: 1, max: 1000000 }),
  query('limit').optional().isString().bail().isInt({ min: 1, max: 100 }),
  checkExact([], { locations: ['query'] }), validate
];
