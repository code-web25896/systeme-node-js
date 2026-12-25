import { spawnSync } from 'node:child_process';

const { DB_NAME, DB_USER, DB_PASSWORD, DB_HOST = '127.0.0.1', DB_PORT = '3306', DB_BUILD_HOST } = process.env;
const parts = [DB_NAME, DB_USER, DB_PASSWORD];
const supplied = parts.filter(value => value !== undefined && value !== '').length;
if (supplied > 0 && supplied < parts.length) {
  console.error('Configure DB_NAME, DB_USER et DB_PASSWORD ensemble.');
  process.exit(1);
}
if (process.env.DATABASE_URL) {
  const databaseUrl = new URL(process.env.DATABASE_URL);
  if (DB_BUILD_HOST) databaseUrl.hostname = DB_BUILD_HOST.trim();
  process.env.DATABASE_URL = databaseUrl.toString();
} else if (DB_NAME && DB_USER && DB_PASSWORD !== undefined) {
  const host = DB_BUILD_HOST?.trim() || DB_HOST.trim();
  process.env.DATABASE_URL = `mysql://${encodeURIComponent(DB_USER.trim())}:${encodeURIComponent(DB_PASSWORD)}@${host}:${DB_PORT.trim()}/${encodeURIComponent(DB_NAME.trim())}`;
}
if (!process.env.DATABASE_URL) {
  console.error('Configure DB_NAME, DB_USER et DB_PASSWORD (ou DATABASE_URL).');
  process.exit(1);
}
const [command, ...args] = process.argv.slice(2);
if (!command) process.exit(0);
const result = spawnSync(command, args, { stdio: 'inherit', env: process.env, shell: process.platform === 'win32' });
process.exit(result.status ?? 1);
