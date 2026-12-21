import {
  CalendarSync,
  ChartPie,
  History,
  type LucideIcon,
  ReceiptText,
  Settings,
  SquarePen,
  Tag,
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
  /** ทรง tile ของแต่ละไอคอนตาม Stitch (polygon ในกรอบ 60 × 58, design-system 8.4 #7) */
  shape: string;
};

/**
 * ไอคอนบน Home เก็บที่เดียว (session-guide 6.5 #1) ตาราง 4×2 / 8×1 วนจาก array นี้
 * ชื่อเป็น English (spec ข้อ 11.1) / ไอคอนตาม design-system 6.1 ยกเว้น CATEGORIES ใช้ `tag` ตาม Stitch (8.4 #7)
 */
export const NAV_ITEMS: NavItem[] = [
  { label: 'Record', icon: SquarePen, href: RECORD_PATH, shape: '3,8 46,3 57,13 54,53 12,56 2,46' },
  {
    label: 'Slips',
    icon: ReceiptText,
    href: SLIPS_PATH,
    badge: 'slips',
    shape: '7,3 47,5 56,14 58,46 49,55 3,53 2,12',
  },
  {
    label: 'Recurring',
    icon: CalendarSync,
    href: RECURRING_PATH,
    badge: 'recurring',
    shape: '2,9 47,3 56,12 57,51 11,56 3,47',
  },
  {
    label: 'Dashboard',
    icon: ChartPie,
    href: DASHBOARD_PATH,
    shape: '7,2 53,6 58,22 53,54 6,52 2,40',
  },
  { label: 'History', icon: History, href: HISTORY_PATH, shape: '3,5 46,3 56,12 57,46 47,55 3,53' },
  { label: 'Categories', icon: Tag, href: '/categories', shape: '7,2 54,7 57,38 50,52 3,54 2,42' },
  { label: 'Channels', icon: Wallet, href: '/channels', shape: '3,8 46,2 57,11 56,52 9,55 2,46' },
  {
    label: 'Settings',
    icon: Settings,
    href: SETTINGS_PATH,
    shape: '6,2 53,5 58,36 48,55 3,52 2,18',
  },
];
