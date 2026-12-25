/** Build the Prisma MySQL URL from Hostinger's separate database fields. */
export function getDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const name = env.DB_NAME?.trim();
  const user = env.DB_USER?.trim();
  const password = env.DB_PASSWORD;
  const host = env.DB_HOST?.trim() || '127.0.0.1';
  const port = env.DB_PORT?.trim() || '3306';
  const fields = [name, user, password];
  const supplied = fields.filter(value => value !== undefined && value !== '').length;

  if (supplied > 0 && supplied < fields.length) {
    throw new Error('Configure les trois variables DB_NAME, DB_USER et DB_PASSWORD ensemble.');
  }
  if (name && user && password !== undefined) {
    return `mysql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${encodeURIComponent(name)}`;
  }
  if (env.DATABASE_URL) return env.DATABASE_URL;
  if (env.AIB_DEMO_MODE === 'true') return 'mysql://demo:demo@localhost:3306/aib_demo';
  throw new Error('Configure DB_NAME, DB_USER et DB_PASSWORD (ou DATABASE_URL).');
}
