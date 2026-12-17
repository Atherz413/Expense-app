import { execFileSync } from 'node:child_process';
import { getTestDatabaseUrl } from './test-database';

/** ใช้ migrate deploy ไม่ใช้ db push: push ไม่สร้าง index และ CHECK ที่เขียนเป็น raw SQL */
export default function globalSetup() {
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: getTestDatabaseUrl() },
    stdio: 'pipe',
  });
}
