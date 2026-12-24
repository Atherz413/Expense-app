import type { DefaultCategory } from '@expense/shared';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { toast } from 'sonner';
import { api, apiError, renderPage, replyToGet, testId } from '@/test/api';
import { DefaultCategoryList } from './default-category-list';

vi.mock('@/lib/api/client', async () => (await import('@/test/api')).mockClient);

const item = (
  number: number,
  name: string,
  override: Partial<DefaultCategory> = {},
): DefaultCategory => ({
  id: testId(number),
  name,
  type: 'EXPENSE',
  costType: 'FLEXIBLE',
  ...override,
});
const INCOME = { type: 'INCOME', costType: null } as const;
const DEFAULTS = [
  item(1, 'ที่พัก', { costType: 'FIXED' }),
  item(2, 'มื้อหลัก'),
  item(3, 'ขนม'),
  item(4, 'เงินเดือน', INCOME),
];

beforeEach(() => {
  cleanup();
  toast.dismiss();
  vi.resetAllMocks();
});

const show = (reply: unknown = DEFAULTS) => {
  replyToGet({ '/admin/default-categories': reply });
  return renderPage(<DefaultCategoryList />);
};
const namesIn = (section: string) =>
  within(screen.getByRole('region', { name: section }))
    .getAllByRole('listitem')
    .map((row) => row.textContent);
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

test('expense defaults are grouped by cost type without the system category', async () => {
  show();
  expect(await screen.findByText('ขนม')).toBeTruthy();
  expect(namesIn('คงที่')).toEqual(['ที่พัก']);
  expect(namesIn('ผันแปร')).toEqual(['มื้อหลัก', 'ขนม']);
  expect(screen.queryByText('ไม่ระบุหมวด')).toBeNull();
});

test('income defaults have no group heading', async () => {
  show();
  await screen.findByText('ขนม');
  await userEvent.click(screen.getByRole('radio', { name: 'รายรับ' }));
  expect(namesIn('รายรับ')).toEqual(['เงินเดือน']);
  expect(screen.queryByRole('heading', { name: 'รายรับ' })).toBeNull();
});

test('adding shows the field error from the api under the name', async () => {
  show();
  await screen.findByText('ขนม');
  await press('เพิ่มหมวดตั้งต้น');
  const dialog = await screen.findByRole('dialog', { name: 'เพิ่มหมวดตั้งต้น' });
  const name = within(dialog).getByLabelText('ชื่อหมวด');
  expect(name.getAttribute('placeholder')).toBe('เช่น ขนม, ค่าเดินทาง, เงินเดือน');
  api.post.mockRejectedValue(apiError(409, 'มีหมวดตั้งต้นชื่อนี้แล้ว', 'name'));
  await userEvent.type(name, 'Subscription');
  await userEvent.click(within(dialog).getByText('ผันแปร'));
  await userEvent.click(within(dialog).getByRole('button', { name: 'เพิ่มหมวดตั้งต้น' }));
  expect(api.post).toHaveBeenCalledWith('/admin/default-categories', {
    name: 'Subscription',
    type: 'EXPENSE',
    costType: 'FLEXIBLE',
  });
  expect(await within(dialog).findByText('มีหมวดตั้งต้นชื่อนี้แล้ว')).toBeTruthy();
});

test('adding succeeds with a toast', async () => {
  show();
  await screen.findByText('ขนม');
  await press('เพิ่มหมวดตั้งต้น');
  const dialog = await screen.findByRole('dialog', { name: 'เพิ่มหมวดตั้งต้น' });
  api.post.mockResolvedValue({ data: item(9, 'ของสะสม') });
  await userEvent.type(within(dialog).getByLabelText('ชื่อหมวด'), 'ของสะสม');
  await userEvent.click(within(dialog).getByText('ผันแปร'));
  await userEvent.click(within(dialog).getByRole('button', { name: 'เพิ่มหมวดตั้งต้น' }));
  expect(await screen.findByText('เพิ่มหมวดตั้งต้นแล้ว')).toBeTruthy();
});

test('editing shows the type as text and saves name and cost type', async () => {
  show();
  await userEvent.click(await screen.findByText('ขนม'));
  const dialog = await screen.findByRole('dialog', { name: 'แก้ไขหมวดตั้งต้น' });
  expect(dialog.textContent).toContain('ประเภทรายจ่าย');
  expect(dialog.textContent).toContain('เปลี่ยนประเภทหลังสร้างไม่ได้');
  api.patch.mockResolvedValue({ data: item(3, 'ขนมหวาน') });
  const name = within(dialog).getByLabelText('ชื่อหมวด');
  await userEvent.clear(name);
  await userEvent.type(name, 'ขนมหวาน');
  await userEvent.click(within(dialog).getByRole('button', { name: 'บันทึกการแก้ไข' }));
  expect(api.patch).toHaveBeenCalledWith(`/admin/default-categories/${testId(3)}`, {
    name: 'ขนมหวาน',
    costType: 'FLEXIBLE',
  });
  expect(await screen.findByText('บันทึกการแก้ไขแล้ว')).toBeTruthy();
});

test('deleting asks with the danger button', async () => {
  show();
  await userEvent.click(await screen.findByRole('button', { name: 'ตัวเลือกเพิ่มเติม ขนม' }));
  await userEvent.click(screen.getByRole('menuitem', { name: 'ลบ' }));
  const dialog = await screen.findByRole('dialog', { name: 'ลบหมวดตั้งต้น ขนม?' });
  expect(dialog.textContent).toContain('มีผลกับผู้ใช้ที่สมัครใหม่เท่านั้น');
  api.delete.mockResolvedValue({});
  await userEvent.click(within(dialog).getByRole('button', { name: 'ลบหมวดตั้งต้น' }));
  expect(api.delete).toHaveBeenCalledWith(`/admin/default-categories/${testId(3)}`);
  expect(await screen.findByText('ลบหมวดตั้งต้นแล้ว')).toBeTruthy();
});

test('a type without defaults explains what new users get', async () => {
  show(DEFAULTS.filter((category) => category.type === 'EXPENSE'));
  await screen.findByText('ขนม');
  await userEvent.click(screen.getByRole('radio', { name: 'รายรับ' }));
  expect(screen.getByText('ยังไม่มีหมวดตั้งต้นรายรับ')).toBeTruthy();
  expect(screen.getByText('ผู้ใช้ที่สมัครใหม่จะมีแค่ "ไม่ระบุหมวด" ของประเภทนี้')).toBeTruthy();
  expect(screen.getAllByRole('button', { name: 'เพิ่มหมวดตั้งต้น' })).toHaveLength(1);
});

test('loading and error', async () => {
  replyToGet({});
  renderPage(<DefaultCategoryList />);
  expect(screen.getByRole('status', { name: 'กำลังโหลด' })).toBeTruthy();
  cleanup();
  show(new Error('network'));
  expect(await screen.findByText('ไม่สามารถดึงหมวดตั้งต้นได้ กรุณาลองใหม่อีกครั้ง')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'เพิ่มหมวดตั้งต้น' })).toBeTruthy();
});
