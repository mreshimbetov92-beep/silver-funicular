import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
export const COOKIE_NAME = 'idrok_session';
export const SESSION_SECONDS = 8 * 60 * 60;
export const normalizeEmail = (email) =>
  typeof email === 'string' ? email.trim().toLowerCase() : '';
export const validEmail = (email) =>
  email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
export const validPassword = (password) =>
  typeof password === 'string' && password.length >= 12 && password.length <= 128;
export const validName = (name) =>
  typeof name === 'string' && name.trim().length >= 1 && name.trim().length <= 28;

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return `scrypt:${salt}:${(await derive(password, salt, 64, options)).toString('hex')}`;
}

export async function verifyPassword(password, hash) {
  const [, salt, expected] = hash.split(':');
  const actual = await derive(password, salt, 64, options);
  return timingSafeEqual(actual, Buffer.from(expected, 'hex'));
}

export const hashToken = (token) => createHash('sha256').update(token).digest('hex');
export function sessionToken(req) {
  const token = req.headers.cookie
    ?.split(';')
    .map((value) => value.trim())
    .find((value) => value.startsWith(COOKIE_NAME + '='))
    ?.slice(COOKIE_NAME.length + 1);
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : '';
}
export const sessionCookie = (token, config, seconds = SESSION_SECONDS) =>
  `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${seconds}${config.secure ? '; Secure' : ''}`;

export async function createSession(client, userId, config) {
  const token = randomBytes(32).toString('base64url');
  await client.query('DELETE FROM auth_sessions WHERE user_id = $1 AND expires_at <= now()', [
    userId,
  ]);
  await client.query(
    "INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '8 hours')",
    [hashToken(token), userId],
  );
  return sessionCookie(token, config);
}

export async function createUser(client, { email, name, password, role = 'student' }) {
  const id = randomUUID();
  await client.query(
    'INSERT INTO users (id, email, name, password_hash, role) VALUES ($1, $2, $3, $4, $5)',
    [id, normalizeEmail(email), name.trim(), await hashPassword(password), role],
  );
  await client.query(
    "INSERT INTO profiles (user_id, goal) SELECT $1, (data->'dailyGoals'->>0)::integer FROM site_settings WHERE id=true",
    [id],
  );
  return id;
}

export async function authenticatedUser(pool, req) {
  const token = sessionToken(req);
  if (!token) {
    return null;
  }
  const { rows } = await pool.query(
    `SELECT u.id, u.email, u.name, u.role
     FROM auth_sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now() AND NOT u.disabled`,
    [hashToken(token)],
  );
  return rows[0] || null;
}

export async function rateLimit(pool, key, limit) {
  const { rows } = await pool.query(
    `INSERT INTO rate_limits (key, count, expires_at)
     VALUES ($1, 1, now() + interval '15 minutes')
     ON CONFLICT (key) DO UPDATE SET
       count = CASE
         WHEN rate_limits.expires_at <= now() THEN 1
         ELSE rate_limits.count + 1
       END,
       expires_at = CASE
         WHEN rate_limits.expires_at <= now() THEN now() + interval '15 minutes'
         ELSE rate_limits.expires_at
       END
     RETURNING count`,
    [hashToken(key)],
  );
  return rows[0].count <= limit;
}
