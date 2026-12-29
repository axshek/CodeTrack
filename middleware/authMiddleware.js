// server.js checks browser writes here. Protected routers also use requireUser to
// attach a trusted MongoDB identity before passing requests to controllers.
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

// Accept same-origin writes with our custom header. Without CORS permission,
// another origin cannot send that header via browser fetch or an HTML form.
export function protectWrites(req, res, next) {
  res.set('Cache-Control', 'no-store');
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = process.env.APP_ORIGIN || `${req.protocol}://${req.get('host')}`;
  if (req.get('X-CodeTrack') !== '1' ||
      (req.headers.origin && req.headers.origin !== origin) ||
      req.get('Sec-Fetch-Site') === 'cross-site') {
    return res.status(403).json({ error: 'Request origin or CSRF header rejected.' });
  }
  next();
}

// Verify signature and expiry before reading sub. next() continues the middleware chain.
export async function requireUser(req, res, next) {
  let payload;
  try {
    payload = jwt.verify(req.cookies.session, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    return res.status(401).json({ error: 'Please sign in again.' });
  }
  req.user = await User.findById(payload.sub);
  if (!req.user) return res.status(401).json({ error: 'Account unavailable.' });
  next();
}
