import { onlineManager, useMutation, useQuery } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test } from 'vitest';
import { QueryProvider } from './query-provider';

afterEach(() => onlineManager.setOnline(true));

const fail = () => Promise.reject(new Error('offline'));

function Probe() {
  const query = useQuery({ queryKey: ['probe'], queryFn: fail, retry: false });
  const mutation = useMutation({ mutationFn: fail });
  return (
    <button type="button" onClick={() => mutation.mutate()}>
      {query.status} {mutation.status}
    </button>
  );
}

// ค่าเริ่มต้นของ library จะหยุดรอจนเน็ตกลับมา ปุ่มจะค้างที่ "กำลังบันทึก..." โดยไม่มีข้อความบอก
test('requests fail at once when the device is offline', async () => {
  onlineManager.setOnline(false);
  render(
    <QueryProvider>
      <Probe />
    </QueryProvider>,
  );
  await userEvent.click(await screen.findByText('error idle'));
  expect(await screen.findByText('error error')).toBeTruthy();
});
