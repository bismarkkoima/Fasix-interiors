import { createHash, randomBytes, scrypt as cb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const scrypt = promisify(cb);
const DAYS = 7, COST = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const sha = s => createHash('sha256').update(s).digest('hex');

export async function hashPassword(pw) {
  const salt = randomBytes(16);
  return salt.toString('hex') + ':' + (await scrypt(pw, salt, 64, COST)).toString('hex');
}
export async function checkPassword(pw, stored) {
  // Hash even when the user does not exist, so timing does not reveal accounts.
  const [salt, key] = (stored || '00'.repeat(16) + ':' + '00'.repeat(64)).split(':').map(h => Buffer.from(h, 'hex'));
  return timingSafeEqual(await scrypt(pw, salt, 64, COST), key) && !!stored;
}
export async function saveAdmin(db, email, pw) {
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Enter a valid email address.');
  if (pw.length < 12) throw new Error('Use a password of at least 12 characters.');
  db.run('INSERT INTO users(email,pass) VALUES(?,?) ON CONFLICT(email) DO UPDATE SET pass=excluded.pass', email.toLowerCase(), await hashPassword(pw));
  db.run('DELETE FROM sessions WHERE user_id=(SELECT id FROM users WHERE email=?)', email.toLowerCase());
}

const cookie = req => /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1];
export function startSession(db, res, userId, secure) {
  const token = randomBytes(32).toString('hex'), maxAge = DAYS * 864e5;
  db.run('DELETE FROM sessions WHERE expires<?', Date.now());
  db.run('INSERT INTO sessions VALUES(?,?,?,?)', sha(token), userId, randomBytes(24).toString('hex'), Date.now() + maxAge);
  res.cookie('sid', token, { httpOnly: true, sameSite: 'lax', secure, maxAge, path: '/admin' });
}
export function endSession(db, req, res) {
  const t = cookie(req);
  if (t) db.run('DELETE FROM sessions WHERE hash=?', sha(t));
  res.clearCookie('sid', { path: '/admin' });
}
export function readSession(db, req) {
  const t = cookie(req);
  return t && db.get('SELECT s.csrf, u.id, u.email, u.pass FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.hash=? AND s.expires>?', sha(t), Date.now());
}
export const sameToken = (a, b) => typeof a === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));

// Fixed-window limiter, per process. Returns true while the key is within its allowance.
export function limiter(max, ms) {
  const hits = new Map();
  setInterval(() => { for (const [k, v] of hits) if (v.until < Date.now()) hits.delete(k); }, ms).unref();
  return key => {
    let h = hits.get(key);
    if (!h || h.until < Date.now()) hits.set(key, h = { n: 0, until: Date.now() + ms });
    return ++h.n <= max;
  };
}
