import { MESSAGE_MAX_LENGTH } from './line-client';
import { describeRound, retryKeyOf } from './line-messages';

const today = '2026-12-15';
const text = (override: Partial<Parameters<typeof describeRound>[0]>) =>
  describeRound(
    { type: 'AUTO_PAID', name: 'ค่าไฟ', dueDate: today, amount: '419.00', ...override },
    today,
  );

test('the texts of FR-62', () => {
  expect(text({ name: 'Netflix' })).toBe(
    "Netflix ฿419.00 ลงบัญชีให้แล้ว ถ้าไม่ได้ถูกตัดเงิน กด 'ไม่ได้ตัด' ในแอป",
  );
  expect(text({ type: 'DUE_IN_3_DAYS', dueDate: '2026-12-18' })).toBe(
    'ค่าไฟ ครบกำหนด 18 Dec 2026 (อีก 3 วัน)',
  );
  expect(text({ type: 'DUE_TODAY' })).toBe('ค่าไฟ ครบกำหนดวันนี้');
});

test('late messages carry the date of the round', () => {
  expect(text({ type: 'OVERDUE', dueDate: '2026-11-15' })).toBe(
    'ค่าไฟ เลยกำหนดแล้ว (ครบกำหนด 15 Nov 2026)',
  );
  expect(text({ name: 'Netflix', dueDate: '2026-11-15' })).toBe(
    "Netflix ฿419.00 ลงบัญชีให้แล้ว (รอบ 15 Nov 2026) ถ้าไม่ได้ถูกตัดเงิน กด 'ไม่ได้ตัด' ในแอป",
  );
});

test('the longest name and amount still fit in a LINE box', () => {
  const longest = text({
    name: '😀'.repeat(25),
    amount: '9999999.99',
    dueDate: '2026-11-30',
  });
  expect(longest.length).toBeLessThanOrEqual(MESSAGE_MAX_LENGTH);
});

describe('retryKeyOf', () => {
  const messages = [{ text: 'ค่าไฟ', url: 'http://localhost/recurring/1' }];

  test('is a UUID that only depends on what is sent and to whom', () => {
    const key = retryKeyOf('U1', ['a'], messages);
    expect(key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(retryKeyOf('U1', ['a'], messages)).toBe(key);
    const others = [
      retryKeyOf('U2', ['a'], messages),
      retryKeyOf('U1', ['b'], messages),
      retryKeyOf('U1', ['a'], [{ ...messages[0]!, text: 'ค่าน้ำ' }]),
    ];
    expect(new Set([key, ...others]).size).toBe(4);
  });
});
