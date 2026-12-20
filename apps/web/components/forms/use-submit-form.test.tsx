import { paymentChannelInputSchema } from '@expense/shared';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, type AxiosResponse } from 'axios';
import { expect, test, vi } from 'vitest';
import { TextField } from '@/components/ui/text-field';
import { AppToaster } from '@/components/ui/toast';
import { toSubmitFailure } from '@/lib/api/errors';
import { type SubmitResult, useSubmitForm } from './use-submit-form';

function Form({ submit }: { submit: () => Promise<SubmitResult> }) {
  const { onSubmit, fieldProps } = useSubmitForm({
    schema: paymentChannelInputSchema,
    defaultValues: { name: 'KBank' },
    submit,
  });
  return (
    <form onSubmit={onSubmit}>
      <TextField label="ชื่อช่องทาง" {...fieldProps('name')} />
      <button type="submit">ส่ง</button>
      <AppToaster />
    </form>
  );
}

const apiError = (status: number, body: object) =>
  new AxiosError('failed', undefined, undefined, undefined, {
    status,
    data: {
      statusCode: status,
      error: 'x',
      timestamp: '2026-12-17T00:00:00.000Z',
      path: '/x',
      ...body,
    },
  } as AxiosResponse);

async function submitWith(error: unknown) {
  render(<Form submit={vi.fn().mockResolvedValue(toSubmitFailure(error))} />);
  await userEvent.click(screen.getByRole('button', { name: 'ส่ง' }));
}

test('an error of a field is shown under that field only', async () => {
  const message = 'มีช่องทางชื่อนี้แล้ว';
  await submitWith(apiError(409, { message, details: [{ path: 'name', message }] }));
  expect(await screen.findAllByText(message)).toHaveLength(1);
  expect(screen.getByLabelText('ชื่อช่องทาง').getAttribute('aria-invalid')).toBe('true');
});

test.each([
  [apiError(404, { message: 'ไม่พบช่องทางนี้' }), 'ไม่พบช่องทางนี้'],
  [new AxiosError('Network Error'), 'เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่'],
  [new Error('boom'), 'เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่'],
])('any other error is a toast', async (error, message) => {
  await submitWith(error);
  expect((await screen.findByRole('alert')).textContent).toContain(message);
  expect(screen.getByLabelText('ชื่อช่องทาง').getAttribute('aria-invalid')).toBe('false');
});
