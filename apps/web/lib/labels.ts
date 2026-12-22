import type { CostType, RecurringCycle, RecurringMode, TransactionType } from '@expense/shared';

export const TYPE_OPTIONS: readonly { value: TransactionType; label: string }[] = [
  { value: 'EXPENSE', label: 'รายจ่าย' },
  { value: 'INCOME', label: 'รายรับ' },
];

export const COST_TYPE_OPTIONS: readonly { value: CostType; label: string }[] = [
  { value: 'FIXED', label: 'คงที่' },
  { value: 'FLEXIBLE', label: 'ผันแปร' },
];

export const CYCLE_OPTIONS: readonly { value: RecurringCycle; label: string }[] = [
  { value: 'MONTHLY', label: 'ทุกเดือน' },
  { value: 'YEARLY', label: 'ทุกปี' },
];

/** คำอธิบายจาก design-system 5.2 #7 (spec ข้อ 10 F2 บังคับให้อธิบายความต่างในฟอร์ม) */
export const MODE_OPTIONS: readonly { value: RecurringMode; label: string; description: string }[] =
  [
    {
      value: 'AUTO',
      label: 'ตัดอัตโนมัติ',
      description: 'ระบบลงบัญชีให้เองเมื่อถึงวันครบกำหนด เหมาะกับ Netflix, Spotify',
    },
    {
      value: 'REMIND',
      label: 'เตือนให้จ่าย',
      description: 'แจ้งเตือนทาง LINE แล้วกด "จ่ายแล้ว" เอง เหมาะกับค่าไฟ ค่าเน็ต',
    },
  ];
