import {
  confirmReceiptResultSchema,
  isBeingRead,
  paginatedSchema,
  type ReceiptDetail,
  receiptDetailSchema,
  receiptImageUrlSchema,
  receiptSchema,
  type TransactionInput,
} from '@expense/shared';
import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from './client';
import { isNotFound, statusOf } from './errors';
import { refreshAfterTransaction } from './transactions';

const pageSchema = paginatedSchema(receiptSchema);
const LIST_KEY = ['receipts', 'list'];
const detailKey = (id: string) => ['receipts', 'detail', id];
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
    queryKey: detailKey(id),
    queryFn: async () => receiptDetailSchema.parse((await apiClient.get(`/receipts/${id}`)).data),
    refetchInterval: ({ state }) =>
      state.data && isBeingRead(state.data) && !isNotFound(state.error) ? POLL_MS : false,
    // ฟอร์มเริ่มจากค่านี้ครั้งเดียว ถ้าจำไว้ กดย้อนกลับจะเจอฟอร์มของใบที่บันทึกไปแล้ว
    gcTime: 0,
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

/** ให้ AI อ่านใหม่ */
export function useRetryReceipt(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () =>
      receiptSchema.parse((await apiClient.post(`/receipts/${id}/retry`)).data),
    onSuccess: async (receipt) => {
      // คำตอบเก่าที่กำลังโหลดอยู่ต้องไม่มาทับ ไม่งั้นค้างที่ "อ่านไม่สำเร็จ"
      await queryClient.cancelQueries({ queryKey: detailKey(id) });
      // ขึ้น "กำลังอ่าน" ทันที ค่าอื่นได้ใหม่ตอนถามสถานะรอบถัดไป
      queryClient.setQueryData<ReceiptDetail>(
        detailKey(id),
        (old) => old && { ...old, ...receipt },
      );
      refresh(queryClient, LIST_KEY);
    },
    // เช่น อีกเครื่องยืนยันหรือลบไปแล้ว
    onError: () => refresh(queryClient, ['receipts']),
  });
}

/** บันทึกเป็นรายการ ส่งซ้ำได้รายการเดิม (spec ข้อ 11) */
export function useConfirmReceipt(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: TransactionInput) =>
      confirmReceiptResultSchema.parse(
        (await apiClient.post(`/receipts/${id}/confirm`, input)).data,
      ),
    // ไม่โหลดรายละเอียดใหม่ ไม่งั้นฟอร์มหายแวบหนึ่งก่อนไปหน้าถัดไป
    onSuccess: () => refresh(queryClient, LIST_KEY),
    onError: (error) => {
      // ถูกลบหรือกำลังอ่านใหม่จากอีกเครื่อง ให้หน้านี้บอกสถานะจริง / เน็ตหลุดยังอยู่ที่ฟอร์มให้กดซ้ำได้
      if ([404, 409].includes(statusOf(error) ?? 0)) refresh(queryClient, ['receipts']);
    },
    onSettled: () => refreshAfterTransaction(queryClient),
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
