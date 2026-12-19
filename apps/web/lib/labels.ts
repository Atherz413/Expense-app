import type { CostType, TransactionType } from '@expense/shared';

export const TYPE_OPTIONS: readonly { value: TransactionType; label: string }[] = [
  { value: 'EXPENSE', label: 'รายจ่าย' },
  { value: 'INCOME', label: 'รายรับ' },
];

export const COST_TYPE_OPTIONS: readonly { value: CostType; label: string }[] = [
  { value: 'FIXED', label: 'คงที่' },
  { value: 'FLEXIBLE', label: 'ผันแปร' },
];
