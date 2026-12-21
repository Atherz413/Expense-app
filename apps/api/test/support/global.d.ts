import type pg from 'pg';

declare global {
  /** connection ที่ถือล็อกของ DB test ไว้ (test-lock.ts) */
  var testLock: pg.Client | undefined;
}
