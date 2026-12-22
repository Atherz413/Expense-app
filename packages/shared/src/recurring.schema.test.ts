import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { EXAMPLE_ID } from './id.js';
import {
  createRecurringItemInputSchema,
  payOccurrenceInputSchema,
  recurringItemInputSchema,
} from './recurring.schema.js';

const input = {
  name: ' Netflix ',
  amount: '419',
  categoryId: EXAMPLE_ID,
  paymentChannelId: null,
  cycle: 'MONTHLY',
  dueDay: 15,
  dueMonth: null,
  mode: 'AUTO',
};
const messageOf = (override: object) =>
  recurringItemInputSchema.safeParse({ ...input, ...override }).error?.issues[0];

test('trims the name and keeps the amount as text', () => {
  expect(recurringItemInputSchema.parse(input)).toEqual({
    ...input,
    name: 'Netflix',
    amount: '419.00',
  });
});

test('a yearly item needs a month, a monthly item never keeps one', () => {
  expect(messageOf({ cycle: 'YEARLY' })).toMatchObject({
    path: ['dueMonth'],
    message: 'กรุณาเลือกเดือน',
  });
  expect(recurringItemInputSchema.parse({ ...input, dueMonth: 3 }).dueMonth).toBeNull();
  expect(
    recurringItemInputSchema.parse({ ...input, cycle: 'YEARLY', dueMonth: 3 }).dueMonth,
  ).toBe(3);
});

test.each([
  [{ name: '  ' }, 'กรุณากรอกชื่อ'],
  [{ name: 'ก'.repeat(51) }, 'ชื่อยาวเกิน 50 ตัวอักษร'],
  [{ dueDay: undefined }, 'กรุณาเลือกวันที่'],
  [{ dueDay: 0 }, 'กรุณาเลือกวันที่'],
  [{ dueDay: 32 }, 'กรุณาเลือกวันที่'],
  [{ dueDay: 1.5 }, 'กรุณาเลือกวันที่'],
  [{ cycle: 'YEARLY', dueMonth: 13 }, 'กรุณาเลือกเดือน'],
  [{ mode: 'OTHER' }, 'กรุณาเลือกโหมด'],
])('%o is rejected', (override, message) => {
  expect(messageOf(override)?.message).toBe(message);
});

test('a new item can carry an id, but only a v7 one', () => {
  expect(createRecurringItemInputSchema.parse({ ...input, id: EXAMPLE_ID }).id).toBe(EXAMPLE_ID);
  expect(createRecurringItemInputSchema.parse(input).id).toBeUndefined();
  const v4 = '9b2f6f0e-6a0f-4c0f-8a51-0d6c1c1f7f11';
  expect(createRecurringItemInputSchema.safeParse({ ...input, id: v4 }).success).toBe(false);
});

beforeEach(() => void vi.useFakeTimers({ now: new Date('2026-12-14T17:30:00Z') }));
afterEach(() => void vi.useRealTimers());

test('a payment is dated today in Bangkok or earlier', () => {
  const pay = (date: string) =>
    payOccurrenceInputSchema.safeParse({ amount: '1250', date, paymentChannelId: null }).success;
  expect(pay('2026-12-15')).toBe(true);
  expect(pay('2026-12-01')).toBe(true);
  expect(pay('2026-12-16')).toBe(false);
});
