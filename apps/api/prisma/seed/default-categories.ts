import type { CostType, TransactionType } from '../../src/generated/prisma/client';

const category = (type: TransactionType, costType: CostType | null) => (name: string) => ({
  name,
  type,
  costType,
});

const expenses = [
  ...['ที่พัก', 'ค่าน้ำค่าไฟ', 'อินเทอร์เน็ต & โทรศัพท์', 'Subscription'].map(category('EXPENSE', 'FIXED')),
  ...[
    'มื้อหลัก',
    'ขนม',
    'เครื่องดื่ม',
    'เดินทาง',
    'ช้อปปิ้ง',
    'ของใช้',
    'ซ่อมแซม',
    'สุขภาพ',
    'บันเทิง',
    'ของขวัญ & ทำบุญ',
    'อื่นๆ',
  ].map(category('EXPENSE', 'FLEXIBLE')),
];

const incomes = ['เงินเดือน', 'โบนัส', 'รายได้เสริม', 'เงินคืน / ได้รับโอน', 'อื่นๆ'].map(
  category('INCOME', null),
);

/** spec ข้อ 8: sortOrder คือลำดับที่แสดงในประเภทเดียวกัน */
export const DEFAULT_CATEGORIES = [expenses, incomes].flatMap((group) =>
  group.map((item, index) => ({ ...item, sortOrder: index + 1 })),
);
