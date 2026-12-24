import { spawnSync } from 'node:child_process';

const { DB_NAME, DB_USER, DB_PASSWORD, DB_HOST = 'localhost', DB_PORT = '3306' } = process.env;
const fields = [DB_NAME, DB_USER, DB_PASSWORD];
const configuredFields = fields.filter(value => value !== undefined && value !== '').length;
if (configuredFields > 0 && configuredFields < fields.length) {
  console.error('Configure DB_NAME, DB_USER et DB_PASSWORD ensemble.');
  process.exit(1);
}
if (configuredFields === fields.length) {
  process.env.DATABASE_URL = `mysql://${encodeURIComponent(DB_USER.trim())}:${encodeURIComponent(DB_PASSWORD)}@${DB_HOST.trim()}:${DB_PORT.trim()}/${encodeURIComponent(DB_NAME.trim())}`;
}

function run(script) {
  const result = spawnSync('npm', ['run', script], { stdio: 'inherit', env: process.env, shell: process.platform === 'win32' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

// Hostinger supplies DB_* at build time; deploy the schema and upsert the bootstrap admin.
if (process.env.DATABASE_URL) {
  run('db:deploy');
  run('db:seed');
}
run('build:next');
