import { describe, expect, test } from 'vitest';
import { emailSchema, loginSchema, signUpSchema } from './auth.schema.js';

describe('emailSchema', () => {
  test('normalizes surrounding spaces and letter case', () => {
    expect(emailSchema.parse(' Test@Mail.com ')).toBe('test@mail.com');
  });

  test('rejects text that is not an email', () => {
    expect(emailSchema.safeParse('abc').success).toBe(false);
  });

  test('an empty email asks for an email instead of saying the format is wrong', () => {
    const result = emailSchema.safeParse(' ');
    expect(result.error?.issues.map((issue) => issue.message)).toEqual(['กรุณากรอกอีเมล']);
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
});

describe('signUpSchema', () => {
  const valid = { name: 'มิน', email: 'min@mail.com', password: 'Secret1' };
  const errorsFor = (override: Partial<typeof valid>) => {
    const result = signUpSchema.safeParse({ ...valid, ...override });
    return result.success ? [] : result.error.issues.map((issue) => issue.message);
  };

  test('trims the name and drops fields it does not know', () => {
    expect(signUpSchema.parse({ ...valid, name: ' มิน ', role: 'ADMIN' })).toEqual(valid);
  });

  test.each(['   ', 'a'.repeat(51), 'a\u0000b'])('rejects name %j', (name) => {
    expect(errorsFor({ name })).toHaveLength(1);
  });

  test.each([
    ['Abcd1', 'too short'],
    ['secret1', 'no uppercase'],
    ['Secrets', 'no digit'],
  ])('rejects password %s (%s)', (password) => {
    expect(errorsFor({ password })).toHaveLength(1);
  });

  // bcrypt อ่านแค่ 72 byte แรก และอักษรไทยตัวละ 3 byte
  test('password limit is 72 bytes, and the message does not mention bytes', () => {
    expect(errorsFor({ password: `A1${'a'.repeat(70)}` })).toEqual([]);
    expect(errorsFor({ password: `A1${'a'.repeat(71)}` })).toEqual(['รหัสผ่านยาวเกินไป']);
    expect(errorsFor({ password: `A1${'ก'.repeat(23)}` })).toEqual([]);
    expect(errorsFor({ password: `A1${'ก'.repeat(24)}` })).toEqual(['รหัสผ่านยาวเกินไป']);
  });
});

test('login does not reveal the password rules', () => {
  expect(loginSchema.safeParse({ email: 'a@mail.com', password: 'x' }).success).toBe(true);
  expect(loginSchema.safeParse({ email: 'a@mail.com', password: '' }).success).toBe(false);
});
