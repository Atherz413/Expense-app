import {
  categorySchema,
  type CategoryUsage,
  categoryUsageSchema,
  type CreateCategoryInput,
  type TransactionType,
  type UpdateCategoryInput,
} from '@expense/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { apiClient } from './client';

const listSchema = z.array(categorySchema);

/** ทุกหมวดรวม "ไม่ระบุหมวด" ซึ่งอยู่ท้ายเสมอ */
export const useCategories = () =>
  useQuery({
    queryKey: ['categories'],
    queryFn: async () => listSchema.parse((await apiClient.get('/categories')).data),
  });

/** 5 หมวดที่ใช้บ่อยของประเภทนี้ */
export const useFrequentCategories = (type: TransactionType) =>
  useQuery({
    queryKey: ['categories', 'frequent', type],
    queryFn: async () =>
      listSchema.parse((await apiClient.get('/categories/frequent', { params: { type } })).data),
  });

export const useCategoryUsage = (id: string) =>
  useQuery({
    queryKey: ['categories', 'usage', id],
    queryFn: async (): Promise<CategoryUsage> =>
      categoryUsageSchema.parse((await apiClient.get(`/categories/${id}/usage`)).data),
    // จำนวนต้องเป็นของตอนนี้เสมอ ไม่ใช้ค่าที่เคยโหลด
    gcTime: 0,
  });

export const useCreateCategory = () =>
  useCategoryMutation(async (input: CreateCategoryInput) => {
    await apiClient.post('/categories', input);
  });

export const useUpdateCategory = () =>
  useCategoryMutation(async ({ id, ...input }: UpdateCategoryInput & { id: string }) => {
    await apiClient.patch(`/categories/${id}`, input);
  });

export const useDeleteCategory = () =>
  useCategoryMutation(async ({ id, moveToId }: { id: string; moveToId: string }) => {
    await apiClient.delete(`/categories/${id}`, { params: { moveToId } });
  });

/** โหลดใหม่แม้ไม่สำเร็จ เพราะอาจเกิดจากข้อมูลบนจอเก่าแล้ว (เช่น ลบไปแล้วจากอีกเครื่อง) */
function useCategoryMutation<Input>(mutationFn: (input: Input) => Promise<void>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['categories'] });
      // ชื่อหมวดแสดงในรายการด้วย / ลบหมวดแล้วรายการย้ายหมวด ยอดแยกหมวดใน Dashboard เปลี่ยน
      void queryClient.invalidateQueries({ queryKey: ['transactions'] });
      void queryClient.invalidateQueries({ queryKey: ['recurring'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}
