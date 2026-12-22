import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('.', import.meta.url)) } },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./test/setup.ts'],
    // test หน้าตาต้องใช้ layout จริง รันแยกด้วย vitest.layout.config.ts
    exclude: ['**/node_modules/**', '**/*.layout.test.tsx'],
  },
});
