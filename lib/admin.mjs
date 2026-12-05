import {
  createUser,
  normalizeEmail,
  validEmail,
  validName,
  validPassword,
  verifyPassword,
  hashPassword,
} from './auth.mjs';
import { transaction } from './database.mjs';

export function adminCredentials(environment) {
  const email = normalizeEmail(environment.ADMIN_EMAIL);
  const password = environment.ADMIN_PASSWORD;
  if (!email && !password) {
    return null;
  }
  if (!validEmail(email) || !validPassword(password)) {
    throw new Error(
      'Set ADMIN_EMAIL and ADMIN_PASSWORD (12–128 characters) in .env. Quote passwords containing #.',
    );
  }
  const name = environment.ADMIN_NAME?.trim() || 'Administrator';
  if (!validName(name)) {
    throw new Error('ADMIN_NAME must contain 1–28 characters.');
  }
  return { email, password, name, updateName: Boolean(environment.ADMIN_NAME?.trim()) };
}

export async function syncAdministrator(pool, credentials) {
  if (!credentials) {
    return null;
  }
  return transaction(pool, async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(73419207)');
    const {
      rows: [account],
    } = await client.query(
      'SELECT id, role, disabled, name, password_hash FROM users WHERE email = $1 FOR UPDATE',
      [credentials.email],
    );
    if (!account) {
      await createUser(client, { ...credentials, role: 'admin' });
      return 'created';
    }
    if (account.role !== 'admin' || account.disabled) {
      throw new Error(
        'The configured ADMIN_EMAIL belongs to a student or disabled account. Manage its permissions through an active administrator.',
      );
    }
    const passwordChanged = !(await verifyPassword(credentials.password, account.password_hash));
    if (passwordChanged) {
      await client.query('UPDATE users SET password_hash = $2 WHERE id = $1', [
        account.id,
        await hashPassword(credentials.password),
      ]);
      await client.query('DELETE FROM auth_sessions WHERE user_id = $1', [account.id]);
    }
    if (credentials.updateName && credentials.name !== account.name) {
      await client.query('UPDATE users SET name = $2 WHERE id = $1', [
        account.id,
        credentials.name,
      ]);
    }
    return passwordChanged ? 'updated' : 'unchanged';
  });
}
