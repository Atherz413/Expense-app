import {
  type CreateTransactionInput,
  paginatedSchema,
  type Transaction,
  type TransactionFilterParams,
  type TransactionInput,
  transactionSchema,
  transactionSummarySchema,
} from '@expense/shared';
import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from './client';

const pageSchema = paginatedSchema(transactionSchema);
const detailKey = (id: string) => ['transactions', 'detail', id];

type ListParams = TransactionFilterParams & { page?: number; limit?: number };

export const useTransactions = (params: ListParams) =>
  useQuery({
    queryKey: ['transactions', 'list', params],
    queryFn: async () => pageSchema.parse((await apiClient.get('/transactions', { params })).data),
  });

/** ยอดรวมของทุกหน้า เปลี่ยนหน้าแล้วไม่ต้องโหลดใหม่ (key ไม่มีเลขหน้า) */
export const useTransactionSummary = (params: TransactionFilterParams) =>
  useQuery({
    queryKey: ['transactions', 'summary', params],
    queryFn: async () =>
      transactionSummarySchema.parse(
        (await apiClient.get('/transactions/summary', { params })).data,
      ),
  });

export const useTransaction = (id: string) =>
  useQuery({
    queryKey: detailKey(id),
    queryFn: async () => transactionSchema.parse((await apiClient.get(`/transactions/${id}`)).data),
    // ฟอร์มแก้ไขเริ่มจากค่านี้ครั้งเดียว ถ้าใช้ค่าที่เคยโหลดไว้จะบันทึกทับของใหม่กว่า
    gcTime: 0,
  });

export function useCreateTransaction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateTransactionInput) => {
      await apiClient.post('/transactions', input);
    },
    onSettled: () => refreshLists(queryClient),
  });
}

export function useUpdateTransaction(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: TransactionInput) =>
      transactionSchema.parse((await apiClient.put(`/transactions/${id}`, input)).data),
    onSuccess: (updated: Transaction) => queryClient.setQueryData(detailKey(id), updated),
    onSettled: () => refreshLists(queryClient),
  });
}

export function useDeleteTransaction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`/transactions/${id}`);
    },
    onSettled: () => refreshLists(queryClient),
  });
}

function refreshLists(queryClient: QueryClient) {
  refreshAfterTransaction(queryClient);
  // ลบรายการที่มาจากสลิป สลิปถูกลบด้วย / แก้ยอดแล้วยอดในหน้าสลิปเปลี่ยน
  void queryClient.invalidateQueries({ queryKey: ['receipts'] });
}

/** ทุกอย่างที่เปลี่ยนตามรายการ ยกเว้นสลิป */
export function refreshAfterTransaction(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ['transactions', 'list'] });
  void queryClient.invalidateQueries({ queryKey: ['transactions', 'summary'] });
  // ลบหรือแก้รายการที่มาจากรายการประจำ ประวัติรอบเปลี่ยน
  void queryClient.invalidateQueries({ queryKey: ['recurring'] });
  // ยอดใน Dashboard และหลอดบน Home
  void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  // หมวดที่ใช้บ่อยนับจากรายการ ช่องทางและหมวดที่ error อาจถูกลบไปแล้วจากอีกเครื่อง
  void queryClient.invalidateQueries({ queryKey: ['categories'] });
  void queryClient.invalidateQueries({ queryKey: ['payment-channels'] });
}
