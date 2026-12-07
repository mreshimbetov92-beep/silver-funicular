import { isIP } from 'node:net';
import {
  authenticatedUser,
  createSession,
  createUser,
  hashPassword,
  hashToken,
  normalizeEmail,
  rateLimit,
  sessionCookie,
  sessionToken,
  validEmail,
  validName,
  validPassword,
  verifyPassword,
} from './auth.mjs';
import { transaction } from './database.mjs';
import { answerQuestion, getProfile, HttpError, startQuiz } from './learning.mjs';
import { getCatalog, getSettings } from './catalog.mjs';
import { handleManagement } from './management.mjs';

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const dummyHash = await hashPassword('unused-password-for-timing');
const userFields = (user) => ({ id: user.id, email: user.email, name: user.name, role: user.role });

async function readBody(req, limit = 8192) {
  if (!req.headers['content-type']?.startsWith('application/json')) {
    throw new HttpError(415, 'JSON formati talab qilinadi.');
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) {
      throw new HttpError(413, 'So‘rov hajmi juda katta.');
    }
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error();
    }
    return value;
  } catch {
    throw new HttpError(400, 'So‘rov formati noto‘g‘ri.');
  }
}

export async function handleApi(req, pathname, pool, config, send) {
  const json = (status, body, headers = {}) =>
    send(status, JSON.stringify(body), {
      'Content-Type': 'application/json; charset=utf-8',
      Vary: 'Cookie',
      ...headers,
    });
  const allowed = {
    '/api/session': ['GET', 'POST', 'DELETE'],
    '/api/register': ['POST'],
    '/api/profile': ['GET', 'PATCH'],
    '/api/password': ['PUT'],
    '/api/quizzes': ['POST'],
    '/api/catalog': ['GET'],
    '/api/site': ['GET'],
  };
  const answerMatch = pathname.match(/^\/api\/quizzes\/([^/]+)\/answers$/);
  const sessionMatch = pathname.match(
    /^\/api\/admin\/users\/([a-f0-9-]{36})\/sessions\/([a-f0-9-]{36})$/,
  );
  const adminMatch = pathname.match(
    /^\/api\/admin\/(overview|settings|subjects|questions|tests|users)(?:\/([A-Za-z0-9_-]{1,100}))?$/,
  );
  const adminMethods = sessionMatch
    ? ['GET']
    : adminMatch
      ? ['overview', 'settings'].includes(adminMatch[1])
        ? adminMatch[2]
          ? null
          : adminMatch[1] === 'overview'
            ? ['GET']
            : ['GET', 'PATCH']
        : adminMatch[2]
          ? adminMatch[1] === 'users'
            ? ['GET', 'PATCH', 'DELETE']
            : ['PATCH', 'DELETE']
          : ['GET', 'POST']
      : null;
  const methods = allowed[pathname] || (answerMatch ? ['POST'] : adminMethods);
  if (!methods) {
    return json(404, { error: 'Topilmadi.' });
  }
  if (!methods.includes(req.method)) {
    return json(
      405,
      { error: 'So‘rov turi qo‘llab-quvvatlanmaydi.' },
      { Allow: methods.join(', ') },
    );
  }
  if (
    !['GET', 'HEAD'].includes(req.method) &&
    !(config.allowedOrigins || [config.origin]).includes(req.headers.origin)
  ) {
    throw new HttpError(403, 'So‘rov manbasi tasdiqlanmadi. Sahifani yangilang.');
  }
  const user = await authenticatedUser(pool, req);
  if (pathname === '/api/site' || (pathname === '/api/session' && req.method === 'GET')) {
    const site = await getSettings(pool, config);
    return json(
      200,
      pathname === '/api/site'
        ? { site }
        : { authenticated: !!user, user, registrationOpen: site.registrationOpen, site },
    );
  }
  if (pathname === '/api/session' && req.method === 'DELETE') {
    await pool.query('DELETE FROM auth_sessions WHERE token_hash = $1', [
      hashToken(sessionToken(req)),
    ]);
    return json(200, { authenticated: false }, { 'Set-Cookie': sessionCookie('', config, 0) });
  }
  const address = config.trustProxy
    ? req.headers['x-forwarded-for']?.split(',').at(-1)?.trim()
    : req.socket.remoteAddress;
  const ip = isIP(address || '') ? address : req.socket.remoteAddress;
  if (pathname === '/api/register' || (pathname === '/api/session' && req.method === 'POST')) {
    const register = pathname === '/api/register';
    if (register && !(await getSettings(pool, config)).registrationOpen) {
      throw new HttpError(403, 'Ro‘yxatdan o‘tish hozircha yopiq.');
    }
    if (
      !(await rateLimit(pool, `${register ? 'register' : 'login'}:ip:${ip}`, register ? 5 : 30))
    ) {
      return json(
        429,
        { error: 'Juda ko‘p urinish. 15 daqiqadan keyin urinib ko‘ring.' },
        { 'Retry-After': '900' },
      );
    }
    const input = await readBody(req);
    const email = normalizeEmail(input.email);
    if (
      !validEmail(email) ||
      typeof input.password !== 'string' ||
      input.password.length > 128 ||
      !input.password.length
    ) {
      throw new HttpError(400, 'Elektron pochta va parolni tekshiring.');
    }
    if (!(await rateLimit(pool, `login:email:${email}`, 10))) {
      return json(
        429,
        { error: 'Juda ko‘p urinish. 15 daqiqadan keyin urinib ko‘ring.' },
        { 'Retry-After': '900' },
      );
    }
    let id;
    let verifiedHash;
    if (register) {
      if (!validName(input.name) || !validPassword(input.password)) {
        throw new HttpError(400, 'Ism 1–28, parol 12–128 belgidan iborat bo‘lsin.');
      }
      try {
        id = await transaction(pool, (client) =>
          createUser(client, { ...input, email, role: 'student' }),
        );
      } catch (error) {
        if (error.code === '23505') {
          throw new HttpError(
            409,
            'Bu manzil bilan ro‘yxatdan o‘tish imkonsiz. Hisobingizga kirib ko‘ring.',
          );
        }
        throw error;
      }
    } else {
      const {
        rows: [account],
      } = await pool.query('SELECT id, password_hash, disabled FROM users WHERE email = $1', [
        email,
      ]);
      const matches = await verifyPassword(input.password, account?.password_hash || dummyHash);
      if (!account || !matches || account.disabled) {
        throw new HttpError(401, 'Login yoki parol noto‘g‘ri.');
      }
      id = account.id;
      verifiedHash = account.password_hash;
    }
    const cookie = await transaction(pool, async (client) => {
      const {
        rows: [account],
      } = await client.query('SELECT disabled, password_hash FROM users WHERE id = $1 FOR UPDATE', [
        id,
      ]);
      if (account.disabled || (verifiedHash && account.password_hash !== verifiedHash)) {
        throw new HttpError(401, 'Login yoki parol noto‘g‘ri.');
      }
      if (sessionToken(req)) {
        await client.query('DELETE FROM auth_sessions WHERE token_hash = $1', [
          hashToken(sessionToken(req)),
        ]);
      }
      return createSession(client, id, config);
    });
    const {
      rows: [account],
    } = await pool.query('SELECT id, email, name, role FROM users WHERE id = $1', [id]);
    return json(
      register ? 201 : 200,
      { authenticated: true, user: userFields(account) },
      { 'Set-Cookie': cookie },
    );
  }
  if (!user) {
    throw new HttpError(401, 'Hisobingizga qayta kiring.');
  }
  if (req.method !== 'GET' && !(await rateLimit(pool, `write:${user.id}`, 180))) {
    return json(
      429,
      { error: 'So‘rovlar juda ko‘p. Keyinroq urinib ko‘ring.' },
      { 'Retry-After': '900' },
    );
  }
  if (pathname === '/api/profile') {
    if (req.method === 'PATCH') {
      const input = await readBody(req);
      if (
        !validName(input.name) ||
        !(await getSettings(pool, config)).dailyGoals.includes(input.goal)
      ) {
        throw new HttpError(400, 'Sozlamalarni tekshiring.');
      }
      await transaction(pool, async (client) => {
        await client.query('UPDATE users SET name = $2 WHERE id = $1', [
          user.id,
          input.name.trim(),
        ]);
        await client.query('UPDATE profiles SET goal = $2 WHERE user_id = $1', [
          user.id,
          input.goal,
        ]);
      });
    }
    return json(200, { profile: await getProfile(pool, user.id) });
  }
  if (pathname === '/api/password') {
    if (!(await rateLimit(pool, `password:${user.id}`, 10))) {
      return json(
        429,
        { error: 'Juda ko‘p urinish. Keyinroq urinib ko‘ring.' },
        { 'Retry-After': '900' },
      );
    }
    const input = await readBody(req);
    if (
      typeof input.currentPassword !== 'string' ||
      input.currentPassword.length > 128 ||
      !validPassword(input.password)
    ) {
      throw new HttpError(400, 'Yangi parol 12–128 belgidan iborat bo‘lsin.');
    }
    const cookie = await transaction(pool, async (client) => {
      const {
        rows: [account],
      } = await client.query('SELECT password_hash FROM users WHERE id = $1 FOR UPDATE', [user.id]);
      if (!(await verifyPassword(input.currentPassword, account.password_hash))) {
        throw new HttpError(401, 'Joriy parol noto‘g‘ri.');
      }
      await client.query('UPDATE users SET password_hash = $2 WHERE id = $1', [
        user.id,
        await hashPassword(input.password),
      ]);
      await client.query('DELETE FROM auth_sessions WHERE user_id = $1', [user.id]);
      return createSession(client, user.id, config);
    });
    return json(200, { updated: true }, { 'Set-Cookie': cookie });
  }
  if (pathname === '/api/quizzes') {
    return json(201, await startQuiz(pool, user.id, await readBody(req)));
  }
  if (answerMatch) {
    if (!uuid.test(answerMatch[1])) {
      throw new HttpError(404, 'Mashg‘ulot topilmadi.');
    }
    return json(200, await answerQuestion(pool, user.id, answerMatch[1], await readBody(req)));
  }
  if (pathname === '/api/catalog') {
    return json(200, await getCatalog(pool, config));
  }
  if (sessionMatch || adminMatch) {
    if (
      adminMatch &&
      ['users', 'tests'].includes(adminMatch[1]) &&
      adminMatch[2] &&
      !uuid.test(adminMatch[2])
    ) {
      throw new HttpError(404, 'Topilmadi.');
    }
    return handleManagement(req, pathname, pool, config, user, readBody, json);
  }
}
