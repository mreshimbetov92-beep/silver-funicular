import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, writeFile, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { developmentEnvironment } from '../lib/environment.mjs';
import { adminCredentials } from '../lib/admin.mjs';
import { hashToken } from '../lib/auth.mjs';

test('development .env overrides shell values and preserves quoted password characters', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'idrok-env-'));
  const file = join(directory, '.env');
  try {
    await writeFile(file, "PORT=3456\nADMIN_PASSWORD='test-password-#$value'\n");
    const environment = await developmentEnvironment(directory, {
      PORT: '9999',
      HOST: '127.0.0.1',
      NODE_ENV: 'production',
    });
    assert.equal(environment.PORT, '3456');
    assert.equal(environment.HOST, '127.0.0.1');
    assert.equal(environment.ADMIN_PASSWORD, 'test-password-#$value');
    assert.equal(environment.NODE_ENV, 'development');
    await unlink(file);
    assert.equal((await developmentEnvironment(directory, { PORT: '4567' })).PORT, '4567');
  } finally {
    await unlink(file).catch(() => {});
    await rmdir(directory);
  }
});

test('administrator configuration is optional, validated and uses a default name', () => {
  assert.equal(adminCredentials({}), null);
  assert.throws(() => adminCredentials({ ADMIN_EMAIL: 'admin@example.com' }), /ADMIN_PASSWORD/);
  assert.throws(
    () => adminCredentials({ ADMIN_EMAIL: 'bad', ADMIN_PASSWORD: 'test-password-strong' }),
    /ADMIN_EMAIL/,
  );
  assert.throws(
    () => adminCredentials({ ADMIN_EMAIL: 'admin@example.com', ADMIN_PASSWORD: 'short' }),
    /ADMIN_PASSWORD/,
  );
  const credentials = adminCredentials({
    ADMIN_EMAIL: ' ADMIN@EXAMPLE.COM ',
    ADMIN_PASSWORD: 'test-password-strong',
  });
  assert.equal(credentials.email, 'admin@example.com');
  assert.equal(credentials.name, 'Administrator');
});

test('opaque session digests are stable without an environment secret', () => {
  assert.equal(hashToken('one-token'), hashToken('one-token'));
  assert.notEqual(hashToken('one-token'), hashToken('another-token'));
  assert.equal(hashToken('one-token').length, 64);
});
