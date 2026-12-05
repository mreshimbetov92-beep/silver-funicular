export function loadConfig(environment = process.env) {
  const production = environment.NODE_ENV === 'production';
  const port = Number(environment.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be between 1 and 65535.');
  }
  const originUrl = new URL(
    environment.APP_ORIGIN || (!production ? `http://localhost:${port}` : ''),
  );
  if (
    !['http:', 'https:'].includes(originUrl.protocol) ||
    originUrl.username ||
    originUrl.password ||
    originUrl.pathname !== '/' ||
    originUrl.search ||
    originUrl.hash
  ) {
    throw new Error('APP_ORIGIN must be an HTTP origin without a path.');
  }
  if (production && originUrl.protocol !== 'https:') {
    throw new Error('Production APP_ORIGIN must use HTTPS.');
  }
  if (
    !environment.DATABASE_URL &&
    (!environment.DB_HOST ||
      !environment.DB_NAME ||
      !environment.DB_USER ||
      !environment.DB_PASSWORD)
  ) {
    throw new Error('Set DATABASE_URL or DB_HOST, DB_NAME, DB_USER and DB_PASSWORD.');
  }
  const databasePort = Number(environment.DB_PORT || 5432);
  if (!Number.isInteger(databasePort) || databasePort < 1 || databasePort > 65535) {
    throw new Error('DB_PORT must be between 1 and 65535.');
  }
  const ssl = environment.DATABASE_SSL || 'disable';
  if (!['disable', 'verify-full'].includes(ssl)) {
    throw new Error('DATABASE_SSL must be disable or verify-full.');
  }
  if (environment.TRUST_PROXY && !['0', '1'].includes(environment.TRUST_PROXY)) {
    throw new Error('TRUST_PROXY must be 0 or 1.');
  }
  return {
    production,
    port,
    host: environment.HOST || '127.0.0.1',
    origin: originUrl.origin,
    secure: originUrl.protocol === 'https:',
    databaseUrl: environment.DATABASE_URL,
    database: {
      host: environment.DB_HOST,
      port: databasePort,
      database: environment.DB_NAME,
      user: environment.DB_USER,
      password: environment.DB_PASSWORD,
    },
    ssl:
      ssl === 'verify-full'
        ? {
            rejectUnauthorized: true,
            ...(environment.DATABASE_CA
              ? { ca: environment.DATABASE_CA.replace(/\\n/g, '\n') }
              : {}),
          }
        : false,
    trustProxy: environment.TRUST_PROXY === '1',
    registrationOpen: environment.REGISTRATION_OPEN === 'true',
  };
}
