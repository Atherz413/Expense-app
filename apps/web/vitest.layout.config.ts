import { fileURLToPath } from 'node:url';
import { playwright } from '@vitest/browser-playwright';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/**
 * test หน้าตาที่ต้องใช้ layout จริง (jsdom คำนวณความกว้างไม่ได้) เช่น หน้าไม่ล้นจอที่ 360 px
 * รันใน Chromium ผ่าน Playwright: ติดตั้งครั้งแรกด้วย pnpm --filter @expense/web exec playwright install chromium
 */
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('.', import.meta.url)) } },
  // next/link และ next/navigation อ่าน process.env ตอนรันนอก Next
  define: { 'process.env': {} },
  test: {
    include: ['**/*.layout.test.tsx'],
    globals: true,
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium', viewport: { width: 360, height: 780 } }],
    },
  },
});
