import { execFileSync } from 'node:child_process';
import { getTestDatabaseUrl } from './test-database';
import { acquireTestLock } from './test-lock';

/** ใช้ migrate deploy ไม่ใช้ db push: push ไม่สร้าง index และ CHECK ที่เขียนเป็น raw SQL */
export default async function globalSetup() {
  const url = getTestDatabaseUrl();
  // jest ให้ globalTeardown อ่านค่าที่ globalSetup เก็บใน globalThis ได้
  globalThis.testLock = await acquireTestLock(url);
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'pipe',
  });
}
