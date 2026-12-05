import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadConfig } from '../lib/config.mjs';

const environment = {
  DATABASE_URL: 'postgresql://localhost/idrok',
};
test('configuration rejects incomplete and unsafe production settings', () => {
  assert.throws(() => loadConfig({}), /DATABASE/);
  assert.equal(loadConfig(environment).sessionSecret, undefined);
  assert.throws(() => loadConfig({ ...environment, PORT: 'abc' }), /PORT/);
  assert.throws(() => loadConfig({ ...environment, DB_PORT: '0' }), /DB_PORT/);
  assert.throws(() => loadConfig({ ...environment, NODE_ENV: 'production' }));
  assert.throws(
    () => loadConfig({ ...environment, NODE_ENV: 'production', APP_ORIGIN: 'http://idrok.test' }),
    /HTTPS/,
  );
  assert.throws(
    () => loadConfig({ ...environment, APP_ORIGIN: 'https://idrok.test/path' }),
    /origin/,
  );
  assert.throws(() => loadConfig({ ...environment, DATABASE_SSL: 'insecure' }), /DATABASE_SSL/);
  assert.throws(() => loadConfig({ ...environment, TRUST_PROXY: 'yes' }), /TRUST_PROXY/);
  const config = loadConfig({
    ...environment,
    NODE_ENV: 'production',
    APP_ORIGIN: 'https://idrok.test',
    DATABASE_SSL: 'verify-full',
  });
  assert.equal(config.secure, true);
  assert.equal(config.registrationOpen, false);
  assert.equal(config.ssl.rejectUnauthorized, true);
});
