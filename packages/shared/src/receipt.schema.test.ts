import { expect, test } from 'vitest';
import { EXAMPLE_ID } from './id.js';
import { RECEIPT_MAX_BYTES, receiptSchema, uploadReceiptIdSchema } from './receipt.schema.js';

test('5 MB is counted in binary megabytes', () => {
  expect(RECEIPT_MAX_BYTES).toBe(5_242_880);
});

test('the id is optional and must be a UUID v7', () => {
  expect(uploadReceiptIdSchema.parse(undefined)).toBeUndefined();
  expect(uploadReceiptIdSchema.parse(EXAMPLE_ID.toUpperCase())).toBe(EXAMPLE_ID);
  const v4 = '7c0f1f6e-3f0a-4b7e-9a51-0d7a4f3f2b11';
  for (const id of ['', 'abc', v4]) {
    expect(uploadReceiptIdSchema.safeParse(id).error?.issues[0]?.message).toBe('รหัสสลิปไม่ถูกต้อง');
  }
});

test('the response has no place for the file location', () => {
  const receipt = {
    id: EXAMPLE_ID,
    status: 'UPLOADED',
    amount: null,
    createdAt: '2026-12-23T05:30:00.000Z',
    transactionId: null,
  };
  expect(receiptSchema.parse({ ...receipt, imageKey: 'receipts/a/b.jpg' })).toEqual(receipt);
});
