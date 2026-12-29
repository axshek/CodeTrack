// authRoutes calls these handlers to create accounts, check credentials and manage sessions.
import bcrypt from 'bcrypt';
import User from '../models/User.js';
import { generateToken, lifetime } from '../utils/generateToken.js';

const cookie = {
  httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/'
};

// Explicitly choose public fields. A freshly created document still contains its password.
function publicUser({ _id, name, email, createdAt }) {
  return { _id, name, email, createdAt };
}

// Send a signed cookie plus the profile. Cookie maxAge uses milliseconds.
function startSession(res, user, status) {
  res.cookie('session', generateToken(user._id), { ...cookie, maxAge: lifetime * 1000 });
  res.status(status).json({ data: publicUser(user) });
}

// Destructure validated fields, await bcrypt's salted hash, then insert one account.
// The database's unique index also handles simultaneous duplicate registrations.
export async function register(req, res) {
  const { name, email, password } = req.body;
  const hash = await bcrypt.hash(password, 12);
  const user = await User.create({ name, email, password: hash });
  startSession(res, user, 201);
}

// Only this query opts into reading the hash. bcrypt.compare returns a Promise<boolean>.
export async function login(req, res) {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+password');
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ error: 'Incorrect email or password.' });
  }
  startSession(res, user, 200);
}

// Remove the browser's session cookie using the original cookie options.
export function logout(req, res) {
  res.clearCookie('session', cookie);
  res.json({ data: null });
}

// Read the already authenticated user without another database round trip.
export function profile(req, res) {
  res.json({ data: publicUser(req.user) });
}
