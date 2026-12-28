import { getTestDatabaseUrl } from './test-database';

// รันก่อน import AppModule เพื่อให้แอปที่เปิดใน test ใช้ expense_test เสมอ
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = getTestDatabaseUrl();
// ไม่ให้ test ยิง R2, Claude หรือ LINE จริงแม้ apps/api/.env มี key: ConfigModule ใช้ค่าใน process.env ก่อนไฟล์ .env
for (const name of [
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET',
  'ANTHROPIC_API_KEY',
  'LINE_CHANNEL_SECRET',
  'LINE_CHANNEL_ACCESS_TOKEN',
  'LINE_BASIC_ID',
]) {
  process.env[name] = '';
}
process.env.RECEIPT_DAILY_LIMIT = '50';
