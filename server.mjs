import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve, sep, extname } from 'node:path';
import { handleApi } from './lib/api.mjs';
import { loadConfig } from './lib/config.mjs';
import { createDatabase } from './lib/database.mjs';
import { HttpError } from './lib/learning.mjs';
import { adminCredentials, syncAdministrator } from './lib/admin.mjs';
import { migrate } from './scripts/migrate.mjs';
import { maintainDatabase } from './lib/maintenance.mjs';

const root = fileURLToPath(new URL('./dist/', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};
const baseHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; '),
};

export function createAppServer(config, pool, options = {}) {
  const server = http.createServer(async (req, res) => {
    const send = (status, body, headers = {}) => {
      res.writeHead(status, {
        ...baseHeaders,
        ...(config.secure ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}),
        'Cache-Control': 'no-store',
        ...headers,
      });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    try {
      const pathname = decodeURIComponent((req.url || '/').split('?')[0]);
      if (pathname === '/health') {
        if (!['GET', 'HEAD'].includes(req.method)) {
          return send(405, '', { Allow: 'GET, HEAD' });
        }
        try {
          await pool.query('SELECT 1');
          return send(200, JSON.stringify({ status: 'ok' }), {
            'Content-Type': 'application/json',
          });
        } catch {
          return send(503, JSON.stringify({ status: 'unavailable' }), {
            'Content-Type': 'application/json',
          });
        }
      }
      if (pathname.startsWith('/api/')) {
        return await handleApi(req, pathname, pool, config, send);
      }
      if (options.frontend) {
        return options.frontend(req, res, (error) => {
          if (error) {
            console.error('Frontend request failed:', error.code || error.name);
            return send(500, 'Frontend request failed');
          }
          send(404, 'Not found');
        });
      }
      if (!['GET', 'HEAD'].includes(req.method)) {
        return send(405, '', { Allow: 'GET, HEAD' });
      }
      if (
        !pathname.startsWith('/') ||
        pathname.includes('\\') ||
        pathname.includes('\0') ||
        pathname.split('/').some((part) => part.startsWith('.'))
      ) {
        return send(404, 'Not found');
      }
      const file = pathname === '/' ? resolve(root, 'index.html') : resolve(root, '.' + pathname);
      if (!file.startsWith(root.endsWith(sep) ? root : root + sep)) {
        return send(404, 'Not found');
      }
      try {
        const body = await readFile(file);
        return send(200, body, {
          'Content-Type': types[extname(file)] || 'application/octet-stream',
          'Cache-Control': pathname.startsWith('/assets/')
            ? 'public, max-age=31536000, immutable'
            : 'no-cache',
        });
      } catch (error) {
        if (['ENOENT', 'EISDIR', 'ENOTDIR'].includes(error.code)) {
          return send(404, 'Not found');
        }
        throw error;
      }
    } catch (error) {
      if (error instanceof URIError) {
        return send(400, 'Bad request');
      }
      if (error instanceof HttpError) {
        return send(error.status, JSON.stringify({ error: error.message }), {
          'Content-Type': 'application/json; charset=utf-8',
        });
      }
      console.error('Request failed:', error.code || error.name);
      if (!res.headersSent) {
        send(500, JSON.stringify({ error: 'Server xatosi. Keyinroq urinib ko‘ring.' }), {
          'Content-Type': 'application/json; charset=utf-8',
        });
      } else {
        res.end();
      }
    }
  });
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  server.keepAliveTimeout = 5000;
  server.maxRequestsPerSocket = 1000;
  return server;
}

export async function startApplication(environment = process.env, { development = false } = {}) {
  const config = loadConfig(environment);
  if (development) {
    const origin = new URL(config.origin);
    if (origin.protocol !== 'http:') {
      throw new Error('Use an http:// APP_ORIGIN for local development.');
    }
    origin.port = String(config.port);
    config.origin = origin.origin;
    config.allowedOrigins = [config.origin];
    if (['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)) {
      config.allowedOrigins = ['localhost', '127.0.0.1', '[::1]'].map(
        (host) => new URL(`http://${host}:${config.port}`).origin,
      );
    }
  }
  const credentials = adminCredentials(environment);
  const pool = createDatabase(config);
  let server;
  let frontend;
  let cleanup;
  let closed = false;
  async function close() {
    if (closed) {
      return;
    }
    closed = true;
    clearInterval(cleanup);
    if (frontend) {
      await frontend.close();
    }
    if (server?.listening) {
      const force = setTimeout(() => server.closeAllConnections(), 5000);
      force.unref();
      await new Promise((resolve) => server.close(resolve));
      clearTimeout(force);
    }
    await pool.end();
  }
  try {
    if (development) {
      const {
        rows: [schema],
      } = await pool.query("SELECT to_regclass('public.schema_migrations') AS name");
      let pending = !schema.name;
      if (schema.name) {
        const applied = new Set(
          (await pool.query('SELECT name FROM schema_migrations')).rows.map((row) => row.name),
        );
        const { readdir } = await import('node:fs/promises');
        pending = (await readdir(new URL('./migrations/', import.meta.url))).some(
          (name) => name.endsWith('.sql') && !applied.has(name),
        );
      }
      if (pending) {
        await migrate(pool);
        console.log('Database migrations applied.');
      }
    } else {
      await pool.query('SELECT name FROM schema_migrations LIMIT 1');
      await readFile(resolve(root, 'index.html'));
    }
    const admin = await syncAdministrator(pool, credentials);
    if (admin && admin !== 'unchanged') {
      console.log(`Environment administrator ${admin}.`);
    }
    const options = {};
    server = createAppServer(config, pool, options);
    if (development) {
      const { createServer } = await import('vite');
      frontend = await createServer({
        root: fileURLToPath(new URL('./', import.meta.url)),
        mode: 'development',
        server: {
          middlewareMode: true,
          hmr: { server },
          watch: { ignored: ['**/.env', '**/.env.*'] },
        },
        appType: 'spa',
      });
      options.frontend = frontend.middlewares;
    }
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(config.port, config.host, () => {
        server.removeListener('error', reject);
        resolve();
      });
    });
    cleanup = setInterval(
      async () => {
        try {
          await maintainDatabase(pool);
        } catch (error) {
          console.error('Database cleanup failed:', error.code || error.name);
        }
      },
      15 * 60 * 1000,
    );
    cleanup.unref();
    console.log(`Idrok ${development ? 'development' : 'server'} ready: ${config.origin}`);
    return { server, pool, config, close };
  } catch (error) {
    await close();
    throw error;
  }
}

export function startupMessage(error) {
  const messages = {
    ECONNREFUSED:
      'PostgreSQL is unreachable. Start PostgreSQL and check DB_HOST / DB_PORT in .env.',
    '28P01': 'PostgreSQL rejected the credentials. Check DB_USER / DB_PASSWORD in .env.',
    '3D000': 'The configured database does not exist. Create DB_NAME in PostgreSQL first.',
    42501:
      'The database user lacks required permissions. Run npm run migrate with the database owner.',
    '42P01': 'The database schema is missing. Run npm run migrate first.',
    EADDRINUSE:
      'The configured PORT is already in use. Stop the other server or change PORT in .env.',
  };
  return messages[error.code] || error.message;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const app = await startApplication();
    const shutdown = () => {
      const force = setTimeout(() => process.exit(1), 10000);
      force.unref();
      app.close().then(() => process.exit(0));
    };
    process.once('SIGTERM', shutdown);
    process.once('SIGINT', shutdown);
  } catch (error) {
    console.error(startupMessage(error));
    process.exitCode = 1;
  }
}
