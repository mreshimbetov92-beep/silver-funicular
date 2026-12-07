import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, writeFile, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';
import { setTimeout } from 'node:timers/promises';
import { testDatabase } from './postgres.mjs';
import { startDevelopment } from '../scripts/dev.mjs';

async function freePort() {
  const socket = net.createServer();
  await new Promise((resolve) => socket.listen(0, '127.0.0.1', resolve));
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

async function eventually(action) {
  const deadline = Date.now() + 20000;
  let failure;
  while (Date.now() < deadline) {
    try {
      return await action();
    } catch (error) {
      failure = error;
      await setTimeout(150);
    }
  }
  throw failure;
}

test('one development command serves the frontend/API and reloads .env administrator settings', async () => {
  const database = await testDatabase();
  const directory = await mkdtemp(join(tmpdir(), 'idrok-dev-'));
  const file = join(directory, '.env');
  const port = await freePort();
  let app;
  const password = 'development-password-#$value';
  const updatedPassword = 'updated-development-password-#$value';
  const env = (value) =>
    `DATABASE_URL='${database.url}'\nHOST=127.0.0.1\nPORT=${port}\nAPP_ORIGIN=http://localhost:3000\nADMIN_EMAIL=development@example.com\nADMIN_PASSWORD='${value}'\nREGISTRATION_OPEN=true\n`;
  const base = `http://127.0.0.1:${port}`;
  const login = (value) =>
    fetch(base + '/api/session', {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'development@example.com', password: value }),
    });
  try {
    await writeFile(file, env(password));
    app = await startDevelopment(directory, {});
    const page = await fetch(base);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert(html.includes('/@vite/client'));
    assert(!html.includes(password));
    const response = await login(password);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).user.role, 'admin');
    const cookie = response.headers.get('set-cookie').split(';')[0];
    const session = () => fetch(base + '/api/session', { headers: { Cookie: cookie } });
    assert.equal((await (await session()).json()).authenticated, true);
    const rejected = await fetch(base + '/api/session', {
      method: 'DELETE',
      headers: { Origin: 'http://evil.test' },
    });
    assert.equal(rejected.status, 403);
    await writeFile(file, env(password) + '\n');
    await setTimeout(1500);
    await eventually(async () => {
      assert.equal((await (await session()).json()).authenticated, true);
    });
    await writeFile(file, env(updatedPassword));
    await setTimeout(1500);
    await eventually(async () => {
      const changed = await login(updatedPassword);
      assert.equal(changed.status, 200);
    });
    assert.equal((await (await session()).json()).authenticated, false);
    assert.equal((await login(password)).status, 401);
    const refused = await fetch(base + '/.env');
    assert(!(await refused.text()).includes(updatedPassword));
  } finally {
    await app?.close();
    await unlink(file).catch(() => {});
    await rmdir(directory);
    await database.close();
  }
});
