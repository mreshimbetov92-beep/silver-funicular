import pg from 'pg';

export function createDatabase(config) {
  let connection = config.database;
  if (config.databaseUrl) {
    const url = new URL(config.databaseUrl);
    for (const key of ['sslmode', 'sslcert', 'sslkey', 'sslrootcert']) {
      if (url.searchParams.has(key)) {
        throw new Error(
          'Configure database TLS with DATABASE_SSL and DATABASE_CA, not URL SSL parameters.',
        );
      }
    }
    connection = { connectionString: url.href };
  }
  const pool = new pg.Pool({
    ...connection,
    ssl: config.ssl,
    max: 10,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30000,
    statement_timeout: 10000,
  });
  pool.on('error', (error) =>
    console.error('Database connection error:', error.code || error.name),
  );
  return pool;
}

export async function transaction(pool, action) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await action(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
