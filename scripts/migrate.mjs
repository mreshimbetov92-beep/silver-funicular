import { readdir, readFile } from 'node:fs/promises';
import { loadConfig } from '../lib/config.mjs';
import { createDatabase, transaction } from '../lib/database.mjs';
import { pathToFileURL } from 'node:url';
import pg from 'pg';

export async function migrate(pool, environment = {}) {
  await transaction(pool, async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(73419206)');
    await client.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
    );
    const directory = new URL('../migrations/', import.meta.url);
    for (const name of (await readdir(directory)).filter((name) => name.endsWith('.sql')).sort()) {
      if (
        (await client.query('SELECT 1 FROM schema_migrations WHERE name = $1', [name])).rowCount
      ) {
        continue;
      }
      await client.query(await readFile(new URL(name, directory), 'utf8'));
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
    }
    if (environment.APP_DB_USER || environment.APP_DB_PASSWORD) {
      if (
        !/^[a-z_][a-z0-9_]{0,62}$/.test(environment.APP_DB_USER || '') ||
        !environment.APP_DB_PASSWORD ||
        environment.APP_DB_PASSWORD.length < 32
      ) {
        throw new Error(
          'APP_DB_USER and APP_DB_PASSWORD (at least 32 characters) are required for runtime role provisioning.',
        );
      }
      const {
        rows: [owner],
      } = await client.query('SELECT current_user');
      if (owner.current_user === environment.APP_DB_USER) {
        throw new Error('The runtime role must differ from the migration owner.');
      }
      const role = pg.escapeIdentifier(environment.APP_DB_USER);
      const password = pg.escapeLiteral(environment.APP_DB_PASSWORD);
      if (
        !(
          await client.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [environment.APP_DB_USER])
        ).rowCount
      ) {
        await client.query(`CREATE ROLE ${role}`);
      }
      await client.query(
        `ALTER ROLE ${role} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS PASSWORD ${password}`,
      );
      await client.query(`GRANT USAGE ON SCHEMA public TO ${role}`);
      await client.query(`GRANT SELECT ON schema_migrations TO ${role}`);
      await client.query(
        `GRANT SELECT, INSERT, UPDATE, DELETE ON users, profiles, auth_sessions, quizzes, learning_sessions, rate_limits, subjects, questions, assessments, assessment_subjects, assessment_questions, site_settings TO ${role}`,
      );
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pool = createDatabase(loadConfig());
  try {
    await migrate(pool, process.env);
    console.log('Database migrations applied.');
  } finally {
    await pool.end();
  }
}
