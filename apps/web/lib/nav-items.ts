import {
  CalendarSync,
  ChartPie,
  History,
  type LucideIcon,
  ReceiptText,
  Settings,
  SquarePen,
  Tags,
  Wallet,
} from 'lucide-react';
import { HISTORY_PATH } from './history-path';

export const HOME_PATH = '/home';
export const RECORD_PATH = '/record';
export const SLIPS_PATH = '/slips';
export const RECURRING_PATH = '/recurring';
export const DASHBOARD_PATH = '/dashboard';
export const SETTINGS_PATH = '/settings';

export type BadgeKey = 'slips' | 'recurring';

export type NavItem = {
  label: string;
  icon: LucideIcon;
  href: string;
  /** slips = FAILED + EXTRACTED (warning) / recurring = OVERDUE (danger) — spec ข้อ 10 Home */
  badge?: BadgeKey;
};

/**
 * ไอคอนบน Home เก็บที่เดียว (session-guide 6.5 #1) ตาราง 4×2 / 8×1 วนจาก array นี้
 * ชื่อเป็น English (spec ข้อ 11.1) / ไอคอนตาม design-system 6.1
 */
export const NAV_ITEMS: NavItem[] = [
  { label: 'Record', icon: SquarePen, href: RECORD_PATH },
  { label: 'Slips', icon: ReceiptText, href: SLIPS_PATH, badge: 'slips' },
  { label: 'Recurring', icon: CalendarSync, href: RECURRING_PATH, badge: 'recurring' },
  { label: 'Dashboard', icon: ChartPie, href: DASHBOARD_PATH },
  { label: 'History', icon: History, href: HISTORY_PATH },
  { label: 'Categories', icon: Tags, href: '/categories' },
  { label: 'Channels', icon: Wallet, href: '/channels' },
  { label: 'Settings', icon: Settings, href: SETTINGS_PATH },
];
