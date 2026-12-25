import { spawnSync } from 'node:child_process';

// Hostinger exposes DB variables to build commands. Apply additive Prisma
// migrations there, but never run the seed: builds must not reset credentials
// or insert demo data. Local builds without database variables stay offline.
const hasDatabaseConfig = Boolean(process.env.DATABASE_URL || (process.env.DB_NAME && process.env.DB_USER && process.env.DB_PASSWORD));
if (hasDatabaseConfig) {
  const migration = spawnSync('npm', ['run', 'db:deploy'], {
    stdio: 'inherit',
    env: process.env,
    shell: process.platform === 'win32',
  });
  if (migration.status !== 0) process.exit(migration.status ?? 1);
}

const result = spawnSync('npm', ['run', 'build:next'], {
  stdio: 'inherit',
  env: process.env,
  shell: process.platform === 'win32',
});
process.exit(result.status ?? 1);
