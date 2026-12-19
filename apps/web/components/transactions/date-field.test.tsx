import {
  type BoundFunctions,
  type queries,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { DateField } from './date-field';

const originalZone = process.env.TZ;
beforeAll(() => {
  process.env.TZ = 'America/Los_Angeles';
});
afterAll(() => {
  process.env.TZ = originalZone;
});
// 00:30 ของ 17 Dec เวลาไทย แต่ที่ LA และ UTC ยังเป็น 16 Dec
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-16T17:30:00Z') });
});
afterEach(() => vi.useRealTimers());

async function openCalendar(value = '2026-12-17') {
  const onChange = vi.fn();
  render(<DateField label="วันที่" value={value} onChange={onChange} />);
  await userEvent.click(screen.getByLabelText('วันที่'));
  return { onChange, calendar: within(screen.getByRole('dialog', { name: 'เลือกวันที่' })) };
}
const day = (calendar: BoundFunctions<typeof queries>, number: string) =>
  calendar.getByRole<HTMLButtonElement>('button', { name: new RegExp(`December ${number}, 2026`) });

test('shows the date in the format of the app', () => {
  render(<DateField label="วันที่" value="2026-12-09" onChange={vi.fn()} />);
  expect(screen.getByLabelText('วันที่').textContent).toBe('9 Dec 2026');
});

test('returns exactly the day that was pressed, whatever the time zone of the device', async () => {
  const { onChange, calendar } = await openCalendar();
  expect(calendar.getByText('Dec 2026')).toBeTruthy();
  await userEvent.click(day(calendar, '16th'));
  expect(onChange).toHaveBeenCalledExactlyOnceWith('2026-12-16');
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('closing the calendar returns the focus to the field', async () => {
  const { onChange } = await openCalendar();
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('วันที่')));
  expect(onChange).not.toHaveBeenCalled();
});

test('today in Thailand can be chosen but tomorrow cannot', async () => {
  const { calendar } = await openCalendar('2026-12-01');
  expect(day(calendar, '17th').disabled).toBe(false);
  expect(day(calendar, '18th').disabled).toBe(true);
  expect(calendar.queryByRole('button', { name: 'เดือนถัดไป' })?.ariaDisabled).toBe('true');
});
