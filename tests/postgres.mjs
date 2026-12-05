import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import net from 'node:net';
import pg from 'pg';

const execute = promisify(execFile);

export async function testDatabase() {
  if (process.env.TEST_DATABASE_URL) {
    const admin = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
    const name = `idrok_test_${Date.now()}_${process.pid}`;
    await admin.query(`CREATE DATABASE ${pg.escapeIdentifier(name)}`);
    const url = new URL(process.env.TEST_DATABASE_URL);
    url.pathname = '/' + name;
    return {
      url: url.href,
      close: async () => {
        if (!/^idrok_test_\d+_\d+$/.test(name)) {
          throw new Error('Unexpected test database name.');
        }
        await admin.query(`DROP DATABASE ${pg.escapeIdentifier(name)} WITH (FORCE)`);
        await admin.end();
      },
    };
  }
  const directory = await mkdtemp(join(tmpdir(), 'idrok-postgres-'));
  const binary = (name) => (process.env.PG_BIN ? join(process.env.PG_BIN, name) : name);
  const executePg = (name, args) =>
    execute(binary(name), args, { windowsHide: true, timeout: 30000 });
  const data = join(directory, 'data');
  const socket = net.createServer();
  await new Promise((resolve) => socket.listen(0, '127.0.0.1', resolve));
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  let started = false;
  const close = async () => {
    if (started) {
      await executePg('pg_ctl', ['-D', data, '-m', 'immediate', '-w', 'stop']);
    }
    const target = resolve(directory);
    const prefix = resolve(tmpdir()) + sep;
    if (!target.startsWith(prefix) || !directory.includes('idrok-postgres-')) {
      throw new Error('Unexpected test directory.');
    }
    await rm(target, { recursive: true, force: true });
  };
  try {
    await executePg('initdb', [
      '-D',
      data,
      '--username=postgres',
      '--auth=trust',
      '--encoding=UTF8',
      '--no-locale',
    ]);
    await executePg('pg_ctl', [
      '-D',
      data,
      '-l',
      join(directory, 'postgres.log'),
      '-o',
      `-h 127.0.0.1 -p ${port}`,
      '-w',
      'start',
    ]);
    started = true;
    return { url: `postgresql://postgres@127.0.0.1:${port}/postgres`, close };
  } catch (error) {
    await close();
    throw error;
  }
}
