import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  createTransactionInputSchema,
  listTransactionsQuerySchema,
  transactionInputSchema,
} from './transaction.schema.js';

const id = '0193d7a0-0000-7000-8000-000000000001';
const valid = {
  type: 'EXPENSE',
  amount: '65',
  date: '2026-12-17',
  categoryId: id,
  paymentChannelId: null,
  note: null,
};
const messages = (override: object) =>
  transactionInputSchema
    .safeParse({ ...valid, ...override })
    .error?.issues.map((issue) => issue.message);

// 00:30 ของ 17 Dec เวลาไทย ซึ่ง UTC ยังเป็น 16 Dec
beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-16T17:30:00Z') });
});
afterEach(() => vi.useRealTimers());

describe('transaction', () => {
  test('today in Thailand is allowed, tomorrow is not', () => {
    expect(transactionInputSchema.parse(valid)).toEqual({ ...valid, amount: '65.00' });
    expect(messages({ date: '2026-12-18' })).toEqual(['วันที่ต้องไม่เกินวันนี้']);
  });

  test.each(['2026-02-30', '17/12/2026', '0000-01-01', ''])('rejects date %j', (date) => {
    expect(messages({ date })).toEqual(['วันที่ไม่ถูกต้อง']);
  });

  test('the note is trimmed, empty becomes null and 200 characters is the limit', () => {
    const note = (value: string) => transactionInputSchema.parse({ ...valid, note: value }).note;
    expect(note(' ข้าวมันไก่ ')).toBe('ข้าวมันไก่');
    expect(note('   ')).toBeNull();
    expect(note('ก'.repeat(200))).toHaveLength(200);
    expect(messages({ note: 'ก'.repeat(201) })).toEqual(['หมายเหตุยาวเกิน 200 ตัวอักษร']);
  });

  test('a missing field is explained in Thai', () => {
    expect(messages({ note: undefined })).toEqual(['หมายเหตุไม่ถูกต้อง']);
  });

  test('ids are normalized to the form the database returns', () => {
    const categoryId = 'ABCDEF00-0000-7000-8000-000000000001';
    expect(transactionInputSchema.parse({ ...valid, categoryId }).categoryId).toBe(
      categoryId.toLowerCase(),
    );
  });

  test('a category is required', () => {
    expect(messages({ categoryId: '' })).toEqual(['กรุณาเลือกหมวด']);
  });
});

describe('create', () => {
  const create = (newId: unknown) =>
    createTransactionInputSchema.safeParse({ ...valid, id: newId });

  test('needs a UUID v7 from the form, in the form the database returns', () => {
    expect(create('0193D7A0-0000-7000-8000-0000000000AB').data?.id).toBe(
      '0193d7a0-0000-7000-8000-0000000000ab',
    );
  });

  test('can be left out, then the api makes one', () => {
    const result = create(undefined);
    expect(result.success).toBe(true);
    expect(result.data?.id).toBeUndefined();
  });

  test.each([
    ['not a UUID', 'abc'],
    ['a UUID v4', '0193d7a0-0000-4000-8000-000000000001'],
  ])('rejects an id that is %s', (_, newId) => {
    expect(create(newId).error?.issues).toEqual([
      expect.objectContaining({ path: ['id'], message: 'รหัสรายการไม่ถูกต้อง' }),
    ]);
  });
});

describe('list query', () => {
  const parse = (query: object) => listTransactionsQuerySchema.safeParse(query);
  const errors = (query: object) =>
    parse(query).error?.issues.map(({ path, message }) => ({ path: path.join('.'), message }));

  test('defaults to the first 20 of this month in Thailand', () => {
    // เวลาไทยเป็น 17 Dec แล้ว แม้ UTC ยังเป็น 16 Dec
    expect(parse({}).data).toEqual({ page: 1, limit: 20, from: '2026-12-01', to: '2026-12-31' });
    expect(parse({ page: '2', limit: '100' }).data).toMatchObject({ page: 2, limit: 100 });
  });

  test.each([
    { page: 'abc' },
    { page: '0' },
    { page: '1.5' },
    { page: '999999999999' },
    { page: ['1', '2'] },
    { limit: '101' },
    { from: '2026-12-10', to: '2026-12-09' },
    { from: 'yesterday' },
    { type: 'BOTH' },
    { categoryIds: 'abc' },
    { categoryIds: [id, id] },
    { channelId: 'nothing' },
    { q: 'x'.repeat(101) },
  ])('rejects %j', (query) => {
    expect(parse(query).success).toBe(false);
  });

  test('from alone ends today, to alone starts 365 days earlier', () => {
    expect(parse({ from: '2026-12-10' }).data).toMatchObject({
      from: '2026-12-10',
      to: '2026-12-17',
    });
    expect(parse({ to: '2026-12-10' }).data).toMatchObject({
      from: '2025-12-10',
      to: '2026-12-10',
    });
    expect(parse({ from: '2026-12-10', to: '2026-12-10' }).success).toBe(true);
  });

  test('366 days including both ends is the widest range', () => {
    expect(parse({ from: '2026-01-01', to: '2027-01-01' }).success).toBe(true); // 366 วัน
    expect(errors({ from: '2026-01-01', to: '2027-01-02' })).toEqual([
      { path: 'to', message: 'ช่วงวันที่กว้างได้ไม่เกิน 366 วัน' },
    ]);
    expect(errors({ from: '2025-12-16' })).toEqual([
      { path: 'to', message: 'ช่วงวันที่กว้างได้ไม่เกิน 366 วัน' },
    ]);
  });

  test('from after today when to is left out is explained on from', () => {
    expect(errors({ from: '2026-12-18' })).toEqual([
      { path: 'from', message: 'วันเริ่มต้นต้องไม่เกินวันนี้' },
    ]);
  });

  test('categories are split, lower-cased and de-duplicated', () => {
    const upper = id.toUpperCase();
    expect(parse({ categoryIds: `${upper},${id},` }).data?.categoryIds).toEqual([id]);
  });

  test('up to 200 categories', () => {
    const ids = (count: number) =>
      Array.from(
        { length: count },
        (_, i) => `0193d7a0-0000-7000-8000-${String(i).padStart(12, '0')}`,
      );
    expect(parse({ categoryIds: ids(200).join(',') }).success).toBe(true);
    expect(parse({ categoryIds: ids(201).join(',') }).success).toBe(false);
  });

  test('a channel id or none for no channel', () => {
    expect(parse({ channelId: 'none' }).data?.channelId).toBe('none');
    expect(parse({ channelId: id.toUpperCase() }).data?.channelId).toBe(id);
  });

  test('an empty search is no search', () => {
    expect(parse({ q: '  ' }).data?.q).toBeUndefined();
    expect(parse({ q: ' กาแฟ ' }).data?.q).toBe('กาแฟ');
  });
});
