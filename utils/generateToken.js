// Auth controller uses this helper to keep JWT signing and lifetime together.
import jwt from 'jsonwebtoken';

export const lifetime = 7 * 24 * 60 * 60;

// Sign the account ID as the JWT subject. The payload can be read, so omit secrets.
export function generateToken(id) {
  return jwt.sign({ sub: id.toString() }, process.env.JWT_SECRET, {
    algorithm: 'HS256', expiresIn: lifetime
  });
}
