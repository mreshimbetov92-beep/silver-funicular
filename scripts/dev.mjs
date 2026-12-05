import { watchFile, unwatchFile } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { developmentEnvironment } from '../lib/environment.mjs';
import { startApplication, startupMessage } from '../server.mjs';

process.env.NODE_ENV = 'development';
const root = fileURLToPath(new URL('../', import.meta.url));

export async function startDevelopment(directory = root, inherited = process.env) {
  const envFile = join(directory, '.env');
  let app;
  let stopping = false;
  let restarting = Promise.resolve();

  async function restart() {
    if (stopping) {
      return;
    }
    if (app) {
      await app.close();
      app = null;
    }
    app = await startApplication(await developmentEnvironment(directory, inherited), {
      development: true,
    });
  }

  async function close() {
    stopping = true;
    unwatchFile(envFile);
    await restarting;
    await app?.close();
  }

  await restart();
  watchFile(envFile, { interval: 500 }, (current, previous) => {
    if (current.mtimeMs === previous.mtimeMs && current.size === previous.size) {
      return;
    }
    restarting = restarting.then(async () => {
      console.log('.env changed. Reloading local configuration...');
      try {
        await restart();
      } catch (error) {
        console.error(startupMessage(error));
        console.error('Fix .env to retry automatically.');
      }
    });
  });
  return { close };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const app = await startDevelopment();
    const shutdown = () => {
      const force = setTimeout(() => process.exit(1), 10000);
      force.unref();
      app.close().then(() => process.exit(0));
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  } catch (error) {
    console.error(startupMessage(error));
    process.exitCode = 1;
  }
}
