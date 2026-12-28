import js from '@eslint/js';
import nextVitals from 'eslint-config-next/core-web-vitals';
import prettier from 'eslint-config-prettier';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

const R2_SDK = {
  group: ['@aws-sdk/*', '@smithy/*'],
  message: 'ใช้ ReceiptStorage ใน apps/api/src/storage',
};
const CLAUDE_SDK = {
  group: ['@anthropic-ai/*'],
  message: 'ใช้ SlipAi ใน apps/api/src/ai',
};

/** กฎชื่อเดียวกันที่มาทีหลังแทนที่ทั้งก้อน จึงต้องใส่ตัวที่ยังห้ามให้ครบทุกโฟลเดอร์ */
const onlyAllowSdks = (allowed, files = ['**/*.{ts,tsx,mjs}']) => ({
  files,
  rules: {
    'no-restricted-imports': [
      'error',
      { patterns: [R2_SDK, CLAUDE_SDK].filter((sdk) => !allowed.includes(sdk)) },
    ],
  },
});

export default defineConfig([
  globalIgnores([
    '**/dist/**',
    '**/.next/**',
    '**/coverage/**',
    '**/next-env.d.ts',
    'apps/api/src/generated/**',
    '.superpowers/**',
  ]),
  js.configs.recommended,
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    extends: [nextVitals],
    settings: { next: { rootDir: 'apps/web' } },
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  // บริการภายนอกห่อไว้ที่เดียว (CLAUDE.md ข้อ 5) / แต่ละโฟลเดอร์ที่ห่อใช้ SDK ของตัวเองได้อย่างเดียว
  onlyAllowSdks([]),
  onlyAllowSdks([R2_SDK], ['apps/api/src/storage/**']),
  onlyAllowSdks([CLAUDE_SDK], ['apps/api/src/ai/**']),
  prettier,
]);
