/** @type {import('jest').Config} */
export default {
  testEnvironment: 'node',
  rootDir: 'test',
  testMatch: ['**/*.db-spec.ts'],
  setupFiles: ['<rootDir>/support/env.ts'],
  globalSetup: '<rootDir>/support/global-setup.ts',
  globalTeardown: '<rootDir>/support/global-teardown.ts',
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/../tsconfig.json' }] },
};
