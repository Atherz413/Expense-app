import { getTestDatabaseUrl } from './test-database';

// รันก่อน import AppModule เพื่อให้แอปที่เปิดใน test ใช้ expense_test เสมอ
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = getTestDatabaseUrl();
