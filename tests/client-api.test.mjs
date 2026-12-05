import assert from 'node:assert/strict';
import { test } from 'node:test';
import { api } from '../src/app/api.ts';

test('API client handles unavailable backends without exposing JSON parser errors', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response('', { status: 502 });
    await assert.rejects(api('/api/session'), /Server javob bermayapti/);
    globalThis.fetch = async () => new Response('<html>Proxy error</html>', { status: 500 });
    await assert.rejects(api('/api/session'), /Server javob bermayapti/);
    globalThis.fetch = async () => {
      throw new TypeError('Failed to fetch');
    };
    await assert.rejects(api('/api/session'), /Serverga ulanib bo‘lmadi/);
    globalThis.fetch = async () =>
      Response.json({ error: 'Login yoki parol noto‘g‘ri.' }, { status: 401 });
    await assert.rejects(api('/api/session'), /Login yoki parol/);
    globalThis.fetch = async () => Response.json({ authenticated: false });
    assert.deepEqual(await api('/api/session'), { authenticated: false });
  } finally {
    globalThis.fetch = original;
  }
});
