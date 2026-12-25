import { spawnSync } from 'node:child_process';

const { DB_NAME, DB_USER, DB_PASSWORD, DB_HOST = 'localhost', DB_PORT = '3306', DB_BUILD_HOST } = process.env;
const buildHost = DB_BUILD_HOST?.trim() || 'srv647.hstgr.io';
const fields = [DB_NAME, DB_USER, DB_PASSWORD];
const configuredFields = fields.filter(value => value !== undefined && value !== '').length;
if (configuredFields > 0 && configuredFields < fields.length) {
  console.error('Configure DB_NAME, DB_USER et DB_PASSWORD ensemble.');
  process.exit(1);
}

if (process.env.DATABASE_URL) {
  const databaseUrl = new URL(process.env.DATABASE_URL);
  if (DB_BUILD_HOST || ['127.0.0.1', 'localhost'].includes(databaseUrl.hostname)) databaseUrl.hostname = buildHost;
  process.env.DATABASE_URL = databaseUrl.toString();
} else if (configuredFields === fields.length) {
  const host = DB_BUILD_HOST?.trim() || (['127.0.0.1', 'localhost'].includes(DB_HOST.trim()) ? buildHost : DB_HOST.trim());
  process.env.DATABASE_URL = `mysql://${encodeURIComponent(DB_USER.trim())}:${encodeURIComponent(DB_PASSWORD)}@${host}:${DB_PORT.trim()}/${encodeURIComponent(DB_NAME.trim())}`;
}

function run(script) {
  const result = spawnSync('npm', ['run', script], { stdio: 'inherit', env: process.env, shell: process.platform === 'win32' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (process.env.DATABASE_URL) {
  run('db:deploy');
  run('db:seed');
}
run('build:next');
