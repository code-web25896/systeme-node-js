import { spawnSync } from 'node:child_process';

const result = spawnSync('npm', ['run', 'build:next'], {
  stdio: 'inherit',
  env: process.env,
  shell: process.platform === 'win32',
});
process.exit(result.status ?? 1);
