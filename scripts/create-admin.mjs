import { loadConfig } from '../lib/config.mjs';
import { createDatabase } from '../lib/database.mjs';
import { adminCredentials, syncAdministrator } from '../lib/admin.mjs';

const credentials = adminCredentials(process.env);
if (!credentials) {
  throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in .env.');
}
const pool = createDatabase(loadConfig());
try {
  const result = await syncAdministrator(pool, credentials);
  console.log(`Environment administrator ${result}.`);
} finally {
  await pool.end();
}
