import dbConfig from './jest.db.config.mjs';

/** วัดความเร็วที่ 10,000 รายการ (spec ข้อ 11.1) ไม่รวมใน pnpm test เพราะใช้เวลานาน */
export default { ...dbConfig, testMatch: ['**/*.bench-spec.ts'], testTimeout: 300_000 };
