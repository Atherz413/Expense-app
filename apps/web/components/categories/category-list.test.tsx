import type { Category } from '@expense/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { api, apiError, renderPage, replyToGet, testId } from '@/test/api';
import { CategoryList } from './category-list';

vi.mock('@/lib/api/client', async () => (await import('@/test/api')).mockClient);

const category = (number: number, name: string, override: Partial<Category> = {}): Category => ({
  id: testId(number),
  name,
  type: 'EXPENSE',
  costType: 'FLEXIBLE',
  isProtected: false,
  ...override,
});
const INCOME = { type: 'INCOME', costType: null } as const;
const snack = category(3, 'ขนม');
const CATEGORIES = [
  category(1, 'ที่พัก', { costType: 'FIXED' }),
  category(2, 'มื้อหลัก'),
  snack,
  category(4, 'เงินเดือน', INCOME),
  category(5, 'ไม่ระบุหมวด', { isProtected: true }),
  category(6, 'ไม่ระบุหมวด', { ...INCOME, isProtected: true }),
];

beforeEach(() => {
  vi.resetAllMocks();
  replyToGet({ '/categories': CATEGORIES });
});

const openMenu = async (name: string) => {
  await userEvent.click(await screen.findByRole('button', { name: `ตัวเลือกเพิ่มเติม ${name}` }));
};
const choose = (name: string) => userEvent.click(screen.getByRole('menuitem', { name }));
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const namesIn = (section: string) =>
  within(screen.getByRole('region', { name: section }))
    .getAllByRole('listitem')
    .map((item) => item.textContent);

describe('list', () => {
  test('shows a skeleton while loading', () => {
    replyToGet({});
    renderPage(<CategoryList />);
    expect(screen.getByRole('status', { name: 'กำลังโหลด' })).toBeTruthy();
    expect(screen.queryByText('โหลดข้อมูลไม่สำเร็จ')).toBeNull();
  });

  test('splits expenses by cost type and shows income on its own tab', async () => {
    renderPage(<CategoryList />);
    await screen.findByText('ที่พัก');
    expect(namesIn('คงที่')).toEqual(['ที่พัก']);
    expect(namesIn('ผันแปร')).toEqual(['มื้อหลัก', 'ขนม', 'ไม่ระบุหมวด']);

    await userEvent.click(screen.getByRole('radio', { name: 'รายรับ' }));
    expect(namesIn('รายรับ')).toEqual(['เงินเดือน', 'ไม่ระบุหมวด']);
    expect(screen.queryByText('ที่พัก')).toBeNull();
  });

  test('uncategorized has no menu and cannot be opened', async () => {
    renderPage(<CategoryList />);
    const row = (await screen.findByText('ไม่ระบุหมวด')).closest('li');
    expect(row && within(row).queryByRole('button')).toBeNull();
  });

  test('an error can be tried again', async () => {
    replyToGet({ '/categories': new Error('network') });
    renderPage(<CategoryList />);
    await screen.findByText('โหลดข้อมูลไม่สำเร็จ');
    replyToGet({ '/categories': CATEGORIES });
    await press('ลองใหม่');
    expect(await screen.findByText('ที่พัก')).toBeTruthy();
  });
});

describe('add and edit', () => {
  test('an expense needs a cost type, an income has none', async () => {
    api.post.mockResolvedValue({ data: category(9, 'ฟรีแลนซ์', INCOME) });
    renderPage(<CategoryList />);
    await press('เพิ่มหมวด');
    const dialog = within(screen.getByRole('dialog', { name: 'เพิ่มหมวด' }));
    await userEvent.type(dialog.getByLabelText('ชื่อหมวด'), 'ฟรีแลนซ์');
    expect(dialog.getByText('8 / 30')).toBeTruthy();
    await userEvent.click(dialog.getByRole('button', { name: 'เพิ่มหมวด' }));
    expect(await dialog.findByText('กรุณาเลือกกลุ่มค่าใช้จ่าย')).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();

    await userEvent.click(dialog.getByRole('radio', { name: 'รายรับ' }));
    expect(dialog.queryByRole('radiogroup', { name: 'กลุ่มค่าใช้จ่าย' })).toBeNull();
    await userEvent.click(dialog.getByRole('button', { name: 'เพิ่มหมวด' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.post).toHaveBeenCalledExactlyOnceWith('/categories', {
      name: 'ฟรีแลนซ์',
      type: 'INCOME',
      costType: null,
    });
    expect(screen.getByText('เพิ่มหมวดแล้ว')).toBeTruthy();
  });

  test('pressing a row edits it, the type is fixed and a taken name is shown under the field', async () => {
    const message = 'มีหมวดชื่อนี้แล้ว';
    api.patch.mockRejectedValue(apiError(409, message, 'name'));
    renderPage(<CategoryList />);
    await userEvent.click(await screen.findByRole('button', { name: 'ขนม' }));
    const dialog = within(screen.getByRole('dialog', { name: 'แก้ไขหมวด' }));
    expect(dialog.getByText('เปลี่ยนประเภทหลังสร้างไม่ได้')).toBeTruthy();
    expect(dialog.queryByRole('radiogroup', { name: 'ประเภท' })).toBeNull();

    await userEvent.click(dialog.getByRole('radio', { name: 'คงที่' }));
    await userEvent.click(dialog.getByRole('button', { name: 'บันทึกการแก้ไข' }));
    expect(await dialog.findByText(message)).toBeTruthy();
    expect(api.patch).toHaveBeenCalledExactlyOnceWith(`/categories/${snack.id}`, {
      name: 'ขนม',
      costType: 'FIXED',
    });
  });
});

describe('delete', () => {
  const open = async (usage: unknown) => {
    replyToGet({ '/categories': CATEGORIES, [`/categories/${snack.id}/usage`]: usage });
    renderPage(<CategoryList />);
    await openMenu('ขนม');
    await choose('ลบ');
    return within(await screen.findByRole('dialog', { name: 'ลบหมวด ขนม?' }));
  };

  test('says how much will move and lets you choose where', async () => {
    api.delete.mockResolvedValue({});
    const dialog = await open({ transactionCount: 12, recurringItemCount: 1 });
    expect(await dialog.findByText('มี 12 รายการ และรายการประจำ 1 รายการที่จะถูกย้าย')).toBeTruthy();
    const select = dialog.getByRole('combobox', { name: 'ย้ายไปที่' });
    expect(select.textContent).toContain('ไม่ระบุหมวด');

    select.focus();
    await userEvent.keyboard('{Enter}');
    const options = screen.getAllByRole('option').map((option) => option.textContent);
    expect(options).toEqual(['ย้ายไปที่: ไม่ระบุหมวด', 'ย้ายไปที่: ที่พัก', 'ย้ายไปที่: มื้อหลัก']);
    await userEvent.click(screen.getByRole('option', { name: 'ย้ายไปที่: มื้อหลัก' }));

    await userEvent.click(dialog.getByRole('button', { name: 'ลบและย้ายรายการ' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.delete).toHaveBeenCalledExactlyOnceWith(`/categories/${snack.id}`, {
      params: { moveToId: testId(2) },
    });
    expect(screen.getByText('ลบหมวดแล้ว')).toBeTruthy();
  });

  test('an unused category only needs a confirmation', async () => {
    const dialog = await open({ transactionCount: 0, recurringItemCount: 0 });
    expect(await dialog.findByRole('button', { name: 'ลบหมวด' })).toBeTruthy();
    expect(dialog.queryByRole('combobox')).toBeNull();
  });

  test('cannot delete before knowing how much will move', async () => {
    const dialog = await open(new Error('network'));
    expect(await dialog.findByText('โหลดข้อมูลไม่สำเร็จ')).toBeTruthy();
    expect(dialog.getByRole<HTMLButtonElement>('button', { name: 'ลบหมวด' }).disabled).toBe(true);
  });
});
