import { readFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import { join } from 'node:path';

export async function developmentEnvironment(directory = process.cwd(), inherited = process.env) {
  let local = {};
  try {
    local = parseEnv(await readFile(join(directory, '.env'), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  }
  return { ...inherited, ...local, NODE_ENV: 'development' };
}
