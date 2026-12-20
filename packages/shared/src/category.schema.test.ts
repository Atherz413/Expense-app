import { expect, test } from 'vitest';
import { createCategorySchema, updateCategorySchema } from './category.schema.js';

const messages = (input: unknown) =>
  createCategorySchema.safeParse(input).error?.issues.map((issue) => issue.message);

test('an expense category needs a cost type', () => {
  expect(messages({ name: 'ของสะสม', type: 'EXPENSE' })).toEqual(['กรุณาเลือกกลุ่มค่าใช้จ่าย']);
});

test('an income category never keeps a cost type', () => {
  const input = { name: 'ฟรีแลนซ์', type: 'INCOME', costType: 'FIXED' };
  expect(createCategorySchema.parse(input)).toEqual({
    name: 'ฟรีแลนซ์',
    type: 'INCOME',
    costType: null,
  });
});

test('the name is trimmed and limited to 30 characters', () => {
  const create = (name: string) => ({ name, type: 'INCOME' });
  expect(createCategorySchema.parse(create(' ขนม ')).name).toBe('ขนม');
  expect(createCategorySchema.safeParse(create('ก'.repeat(30))).success).toBe(true);
  expect(messages(create('ก'.repeat(31)))).toEqual(['ชื่อยาวเกิน 30 ตัวอักษร']);
  expect(messages(create('  '))).toEqual(['กรุณากรอกชื่อ']);
  expect(messages(create('a\u0000b'))).toEqual(['มีตัวอักษรที่ใช้ไม่ได้']);
});

test('an update accepts the null cost type that the api returns for income', () => {
  expect(updateCategorySchema.parse({ name: 'โบนัส', costType: null })).toEqual({
    name: 'โบนัส',
    costType: null,
  });
});

test('the type cannot be part of an update', () => {
  expect(updateCategorySchema.parse({ name: 'ขนม', type: 'INCOME' })).toEqual({ name: 'ขนม' });
});
