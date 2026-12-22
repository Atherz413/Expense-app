import {
  type PaymentChannel,
  type PaymentChannelInput,
  paymentChannelSchema,
} from '@expense/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { apiClient } from './client';

const QUERY_KEY = ['payment-channels'];

export const useChannels = () =>
  useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () =>
      z.array(paymentChannelSchema).parse((await apiClient.get('/payment-channels')).data),
  });

export function useCreateChannel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: PaymentChannelInput) =>
      paymentChannelSchema.parse((await apiClient.post('/payment-channels', input)).data),
    onSuccess: (created) => {
      // ใส่ในรายการทันที ฟอร์มที่เลือกช่องทางใหม่ให้เองจะได้แสดงชื่อได้เลย
      queryClient.setQueryData<PaymentChannel[]>(QUERY_KEY, (channels) =>
        channels ? [...channels, created] : undefined,
      );
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: QUERY_KEY }),
  });
}

export function useUpdateChannel() {
  const onSettled = useRefreshAfterChange();
  return useMutation({
    mutationFn: async ({ id, ...input }: PaymentChannel) =>
      paymentChannelSchema.parse((await apiClient.patch(`/payment-channels/${id}`, input)).data),
    onSettled,
  });
}

export function useDeleteChannel() {
  const onSettled = useRefreshAfterChange();
  return useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`/payment-channels/${id}`);
    },
    onSettled,
  });
}

/** โหลดใหม่แม้ไม่สำเร็จ เพราะอาจเกิดจากข้อมูลบนจอเก่าแล้ว */
function useRefreshAfterChange() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    // ชื่อช่องทางแสดงในรายการด้วย
    void queryClient.invalidateQueries({ queryKey: ['transactions'] });
    void queryClient.invalidateQueries({ queryKey: ['recurring'] });
  };
}
