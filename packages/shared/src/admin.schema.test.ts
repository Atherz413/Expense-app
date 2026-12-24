import { expect, test } from 'vitest';
import { adminStatsSchema, adminUserQuerySchema, adminUserSchema } from './admin.schema.js';

test('adminUserQuerySchema trims q and drops it when blank', () => {
  expect(adminUserQuerySchema.parse({ q: '  ' }).q).toBeUndefined();
  expect(adminUserQuerySchema.parse({ q: ' Min ' }).q).toBe('Min');
  expect(adminUserQuerySchema.safeParse({ q: 'x'.repeat(101) }).success).toBe(false);
  expect(adminUserQuerySchema.safeParse({ status: 'DELETED' }).success).toBe(false);
  expect(adminUserQuerySchema.parse({ status: 'SUSPENDED', page: '2' })).toEqual({
    status: 'SUSPENDED',
    page: 2,
    limit: 20,
  });
});

test('adminUserSchema has no private fields', () => {
  expect(Object.keys(adminUserSchema.shape).sort()).toEqual(
    ['createdAt', 'email', 'id', 'lineLinked', 'name', 'role', 'status'].sort(),
  );
});

test('adminStatsSchema allows a missing AI rate only as null', () => {
  const stats = {
    users: { total: 3, active: 2, suspended: 1 },
    newUsersThisMonth: 1,
    transactionsThisMonth: 10,
    receipts: { reading: 1, extracted: 0, failed: 0, confirmed: 2 },
    aiSuccessPercent: null,
    lineLinked: 1,
  };
  expect(adminStatsSchema.parse(stats)).toEqual(stats);
  expect(adminStatsSchema.safeParse({ ...stats, aiSuccessPercent: 101 }).success).toBe(false);
});
