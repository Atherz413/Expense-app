import { existsSync } from 'node:fs';

const TEST_DATABASE_NAME = 'expense_test';

/** test ล้างข้อมูลทุกตาราง จึงยอมทำงานกับ database ชื่อ expense_test เท่านั้น */
export function assertTestDatabase(url: string | undefined): string {
  if (!url) throw new Error('TEST_DATABASE_URL is not set (see apps/api/.env.example)');
  const name = new URL(url).pathname.slice(1);
  if (name !== TEST_DATABASE_NAME) {
    throw new Error(`Refusing to run: database must be "${TEST_DATABASE_NAME}", got "${name}"`);
  }
  return url;
}

export function getTestDatabaseUrl(): string {
  if (existsSync('.env')) process.loadEnvFile('.env');
  return assertTestDatabase(process.env.TEST_DATABASE_URL);
}
