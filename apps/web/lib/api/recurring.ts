import {
  type CreateRecurringItemInput,
  paginatedSchema,
  type PayOccurrenceInput,
  recurringItemDetailSchema,
  type RecurringItemInput,
  recurringItemSchema,
} from '@expense/shared';
import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from './client';

const pageSchema = paginatedSchema(recurringItemSchema);
const LIST_KEY = ['recurring', 'list'];
const detailKey = (id: string) => ['recurring', 'detail', id];

export const useRecurringItems = (page: number) =>
  useQuery({
    queryKey: [...LIST_KEY, page],
    queryFn: async () =>
      pageSchema.parse((await apiClient.get('/recurring-items', { params: { page } })).data),
  });

export const useRecurringItem = (id: string) =>
  useQuery({
    queryKey: detailKey(id),
    queryFn: async () =>
      recurringItemDetailSchema.parse((await apiClient.get(`/recurring-items/${id}`)).data),
  });

export function useCreateRecurringItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateRecurringItemInput) =>
      recurringItemDetailSchema.parse((await apiClient.post('/recurring-items', input)).data),
    // หน้าถัดไปคือรายละเอียดของรายการนี้ แสดงได้ทันที
    onSuccess: (item) => queryClient.setQueryData(detailKey(item.id), item),
    onSettled: () => refreshAll(queryClient),
  });
}

export function useUpdateRecurringItem(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: RecurringItemInput) =>
      recurringItemDetailSchema.parse((await apiClient.put(`/recurring-items/${id}`, input)).data),
    onSuccess: (item) => queryClient.setQueryData(detailKey(id), item),
    onSettled: () => refreshAll(queryClient),
  });
}

export function useDeleteRecurringItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`/recurring-items/${id}`);
    },
    // ไม่โหลดรายละเอียดใหม่ ไม่งั้นขึ้น "ไม่พบ" แวบหนึ่งก่อนกลับหน้ารายการ
    onSettled: () => refreshAll(queryClient, LIST_KEY),
  });
}

/** กดซ้ำหรือส่งใหม่หลัง timeout ไม่เกิดรายการซ้ำ เพราะ api ดูจากสถานะของรอบ (spec ข้อ 10 F2) */
export const usePayRound = () =>
  useRoundMutation(async ({ id, ...input }: PayOccurrenceInput & { id: string }) => {
    await apiClient.post(`/recurring-occurrences/${id}/pay`, input);
  });

export const useSkipRound = () =>
  useRoundMutation(async (id: string) => {
    await apiClient.post(`/recurring-occurrences/${id}/skip`);
  });

/** "ไม่ได้ตัด": ลบรายการที่ระบบลงให้ */
export const useMarkNotCharged = () =>
  useRoundMutation(async (id: string) => {
    await apiClient.post(`/recurring-occurrences/${id}/not-charged`);
  });

function useRoundMutation<Input>(mutationFn: (input: Input) => Promise<void>) {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn, onSettled: () => refreshAll(queryClient) });
}

/** โหลดใหม่แม้ไม่สำเร็จ เพราะอาจเกิดจากข้อมูลบนจอเก่าแล้ว (เช่น จ่ายไปแล้วจากอีกเครื่อง) */
function refreshAll(queryClient: QueryClient, recurringKey = ['recurring']) {
  void queryClient.invalidateQueries({ queryKey: recurringKey });
  // ลงบัญชีหรือลบรายการ ยอดและ badge บน Home เปลี่ยนด้วย
  void queryClient.invalidateQueries({ queryKey: ['transactions'] });
  void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  // หมวดที่ใช้บ่อยนับจากรายการ
  void queryClient.invalidateQueries({ queryKey: ['categories'] });
  void queryClient.invalidateQueries({ queryKey: ['payment-channels'] });
}
