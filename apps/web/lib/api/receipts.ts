import {
  isBeingRead,
  paginatedSchema,
  receiptImageUrlSchema,
  receiptSchema,
} from '@expense/shared';
import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from './client';

const pageSchema = paginatedSchema(receiptSchema);
const LIST_KEY = ['receipts', 'list'];
/**
 * ถามสถานะระหว่างที่ AI อ่าน หยุดเองเมื่ออ่านจบหรือไม่ได้เปิดแท็บอยู่ (spec ข้อ 11.1)
 * ถามไม่สำเร็จ (เน็ตหลุด, 429) ยังใช้ข้อมูลเดิมและถามต่อ query ไม่ขึ้น toast อยู่แล้ว
 */
const POLL_MS = 2000;
/** รูปถึง 5 MB บนเน็ตมือถือ + api รอ R2 ถึง 15 วินาที (spec ข้อ 11.1) */
const UPLOAD_TIMEOUT_MS = 60_000;

export const useReceipts = (page: number) =>
  useQuery({
    queryKey: [...LIST_KEY, page],
    queryFn: async () =>
      pageSchema.parse((await apiClient.get('/receipts', { params: { page } })).data),
    refetchInterval: ({ state }) => (state.data?.data.some(isBeingRead) ? POLL_MS : false),
  });

export const useReceipt = (id: string) =>
  useQuery({
    queryKey: ['receipts', 'detail', id],
    queryFn: async () => receiptSchema.parse((await apiClient.get(`/receipts/${id}`)).data),
  });

/**
 * ลิงก์รูปหมดอายุใน 10 นาที จึงขอใหม่ทุกครั้งที่เปิดหน้า ไม่เก็บไว้ใช้ต่อ (spec ข้อ 9)
 * แต่ไม่ขอเองระหว่างที่เปิดอยู่ เพราะลิงก์ใหม่ = โหลดรูปเดิมซ้ำทั้งรูป
 */
export const useReceiptImageUrl = (id: string) =>
  useQuery({
    queryKey: ['receipt-image-url', id],
    queryFn: async () =>
      receiptImageUrlSchema.parse((await apiClient.get(`/receipts/${id}/image-url`)).data),
    staleTime: Infinity,
    gcTime: 0,
  });

export type ReceiptUpload = { id: string; file: File };

/** ส่งซ้ำด้วย id เดิมได้สลิปเดิม (spec ข้อ 11 "กดบันทึกซ้ำ") */
export function useUploadReceipt() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, file }: ReceiptUpload) => {
      const body = new FormData();
      body.append('id', id);
      body.append('file', file);
      await apiClient.post('/receipts', body, { timeout: UPLOAD_TIMEOUT_MS });
    },
    // ไม่สำเร็จก็โหลดใหม่ เพราะอาจบันทึกไปแล้วแต่คำตอบหายระหว่างทาง
    onSettled: () => refresh(queryClient, LIST_KEY),
  });
}

export function useDeleteReceipt() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`/receipts/${id}`);
    },
    // ไม่โหลดรายละเอียดใหม่ ไม่งั้นขึ้น "ไม่พบ" แวบหนึ่งก่อนกลับหน้ารายการ
    onSuccess: () => refresh(queryClient, LIST_KEY),
    // ข้อมูลบนจออาจเก่า เช่น ยืนยันสลิปไปแล้วจากอีกเครื่อง
    onError: () => refresh(queryClient, ['receipts']),
  });
}

function refresh(queryClient: QueryClient, receiptsKey: string[]) {
  void queryClient.invalidateQueries({ queryKey: receiptsKey });
  // widget "ต้องจัดการ" และ badge บน Home
  void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
}
