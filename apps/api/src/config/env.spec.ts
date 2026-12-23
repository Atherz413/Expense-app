import { validateEnv } from './env';

const validEnv = {
  DATABASE_URL: 'postgresql://expense:expense@localhost:5432/expense',
  WEB_ORIGIN: 'http://localhost:3000',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  REFRESH_TOKEN_SECRET: 'c'.repeat(32),
  INTERNAL_API_SECRET: 'b'.repeat(32),
};

test('names the missing variable', () => {
  expect(() => validateEnv({ ...validEnv, DATABASE_URL: undefined })).toThrow(/DATABASE_URL/);
});

test('does not print the value of a rejected variable', () => {
  const secret = 'mysql://admin:s3cret@host/db';
  let message = '';
  try {
    validateEnv({ ...validEnv, DATABASE_URL: secret });
  } catch (error) {
    message = String(error);
  }
  expect(message).toMatch(/DATABASE_URL/);
  expect(message).not.toContain('s3cret');
});

test('uses port 4000 and development when not set', () => {
  expect(validateEnv(validEnv)).toMatchObject({ PORT: 4000, NODE_ENV: 'development' });
});

test('reads PORT as a number', () => {
  expect(validateEnv({ ...validEnv, PORT: '4100' }).PORT).toBe(4100);
});

test.each(['JWT_ACCESS_SECRET', 'REFRESH_TOKEN_SECRET', 'INTERNAL_API_SECRET'])(
  '%s must be long enough',
  (name) => {
    expect(() => validateEnv({ ...validEnv, [name]: 'short' })).toThrow(name);
  },
);

test('trusts no proxy unless the number of hops is set', () => {
  expect(validateEnv(validEnv).TRUST_PROXY_HOPS).toBe(0);
  expect(validateEnv({ ...validEnv, TRUST_PROXY_HOPS: '1' }).TRUST_PROXY_HOPS).toBe(1);
  expect(() => validateEnv({ ...validEnv, TRUST_PROXY_HOPS: 'true' })).toThrow('TRUST_PROXY_HOPS');
});

test('the refresh token secret must differ from the JWT secret', () => {
  const same = { ...validEnv, REFRESH_TOKEN_SECRET: validEnv.JWT_ACCESS_SECRET };
  expect(() => validateEnv(same)).toThrow('REFRESH_TOKEN_SECRET');
});

test('starts without R2 and allows 50 slips a day', () => {
  expect(validateEnv(validEnv).RECEIPT_DAILY_LIMIT).toBe(50);
  expect(validateEnv({ ...validEnv, R2_BUCKET: '', RECEIPT_DAILY_LIMIT: '' })).toMatchObject({
    RECEIPT_DAILY_LIMIT: 50,
  });
  expect(validateEnv({ ...validEnv, RECEIPT_DAILY_LIMIT: '5' }).RECEIPT_DAILY_LIMIT).toBe(5);
  for (const limit of ['0', '-1', '1.5', 'many']) {
    expect(() => validateEnv({ ...validEnv, RECEIPT_DAILY_LIMIT: limit })).toThrow(
      'RECEIPT_DAILY_LIMIT',
    );
  }
});
