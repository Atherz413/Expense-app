import {
  categoryBreakdownSchema,
  homeBadgesSchema,
  monthSummarySchema,
  pendingReceiptsSchema,
  recurringOverviewSchema,
} from '@expense/shared';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from './client';

/**
 * แต่ละ widget มี query ของตัวเอง พังตัวเดียวแสดง error แค่ใน widget นั้น (session-guide 6.5 #2)
 * key ขึ้นต้นด้วย 'dashboard' บันทึก / แก้ / ลบรายการแล้วโหลดใหม่ทั้งหมด
 */
export const useMonthSummary = (month: string) =>
  useQuery({
    queryKey: ['dashboard', 'summary', month],
    queryFn: async () =>
      monthSummarySchema.parse(
        (await apiClient.get('/dashboard/summary', { params: { month } })).data,
      ),
  });

export const useCategoryBreakdown = (month: string) =>
  useQuery({
    queryKey: ['dashboard', 'categories', month],
    queryFn: async () =>
      categoryBreakdownSchema.parse(
        (await apiClient.get('/dashboard/categories', { params: { month } })).data,
      ),
  });

export const useRecurringOverview = () =>
  useQuery({
    queryKey: ['dashboard', 'recurring'],
    queryFn: async () =>
      recurringOverviewSchema.parse((await apiClient.get('/dashboard/recurring')).data),
  });

export const usePendingReceipts = () =>
  useQuery({
    queryKey: ['dashboard', 'pending-receipts'],
    queryFn: async () =>
      pendingReceiptsSchema.parse((await apiClient.get('/dashboard/pending-receipts')).data),
  });

export const useHomeBadges = () =>
  useQuery({
    queryKey: ['dashboard', 'badges'],
    queryFn: async () => homeBadgesSchema.parse((await apiClient.get('/dashboard/badges')).data),
  });
