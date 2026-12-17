import { expect, test } from 'vitest';
import { emailSchema } from './auth.schema.js';

test('normalizes surrounding spaces and letter case', () => {
  expect(emailSchema.parse(' Test@Mail.com ')).toBe('test@mail.com');
});

test('rejects text that is not an email', () => {
  expect(emailSchema.safeParse('abc').success).toBe(false);
});

// คอลัมน์ User.email เป็น varchar(254)
test('accepts 254 characters and rejects 255', () => {
  const emailOfLength = (length: number) => {
    const domain = `${'b'.repeat(60)}.${'c'.repeat(60)}.${'d'.repeat(60)}.com`;
    const local = 'a'.repeat(length - domain.length - 1);
    return `${local}@${domain}`;
  };
  expect(emailOfLength(254)).toHaveLength(254);
  expect(emailSchema.safeParse(emailOfLength(254)).success).toBe(true);
  expect(emailSchema.safeParse(emailOfLength(255)).success).toBe(false);
});
