import { type LineLink, lineLinkSchema } from '@expense/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from './client';

const LINK_KEY = ['line', 'link'];
/** ระหว่างมีรหัสค้าง ถามว่าพิมพ์รหัสในแชทแล้วหรือยัง หยุดเองเมื่อไม่ได้เปิดแท็บอยู่ */
const POLL_MS = 3000;

export const useLineLink = () =>
  useQuery({
    queryKey: LINK_KEY,
    queryFn: async () => lineLinkSchema.parse((await apiClient.get('/line/link')).data),
    refetchInterval: ({ state }) => (state.data?.code ? POLL_MS : false),
  });

export const useRequestLineCode = () =>
  useLinkMutation(async () => lineLinkSchema.parse((await apiClient.post('/line/link-code')).data));

export const useUnlinkLine = () =>
  useLinkMutation(async () => {
    await apiClient.delete('/line/link');
    return { isLinked: false, code: null };
  });

function useLinkMutation(mutationFn: () => Promise<Partial<LineLink>>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async (change) => {
      // คำตอบเก่าที่กำลังโหลดอยู่ต้องไม่มาทับ
      await queryClient.cancelQueries({ queryKey: LINK_KEY });
      queryClient.setQueryData<LineLink>(LINK_KEY, (old) => old && { ...old, ...change });
    },
    // ข้อมูลบนจออาจเก่า เช่น ผูกไปแล้วจากอีกเครื่อง หรือคำตอบหายระหว่างทาง
    onError: () => void queryClient.invalidateQueries({ queryKey: LINK_KEY }),
  });
}
