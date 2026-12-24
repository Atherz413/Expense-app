import {
  type AdminUser,
  type AdminUserQuery,
  adminStatsSchema,
  adminUserSchema,
  type CreateCategoryInput,
  defaultCategorySchema,
  paginatedSchema,
  type UpdateCategoryInput,
} from '@expense/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { apiClient } from './client';

const STATS_KEY = ['admin', 'stats'];
const USERS_KEY = ['admin', 'users'];
const DEFAULTS_KEY = ['admin', 'default-categories'];

export const useAdminStats = () =>
  useQuery({
    queryKey: STATS_KEY,
    queryFn: async () => adminStatsSchema.parse((await apiClient.get('/admin/stats')).data),
  });

const userPageSchema = paginatedSchema(adminUserSchema);
export type AdminUserFilter = Pick<AdminUserQuery, 'q' | 'status' | 'page'>;

export const useAdminUsers = ({ q, status, page }: AdminUserFilter) =>
  useQuery({
    queryKey: [...USERS_KEY, { q, status, page }],
    queryFn: async () =>
      userPageSchema.parse(
        (await apiClient.get('/admin/users', { params: { q, status, page } })).data,
      ),
  });

/** สำเร็จหรือไม่ก็โหลดใหม่ เพราะสถานะบนจออาจเก่าแล้ว (เช่น ADMIN อีกแท็บเพิ่งเปลี่ยน) */
function useAdminUserAction(action: 'suspend' | 'activate') {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string): Promise<AdminUser> =>
      adminUserSchema.parse((await apiClient.post(`/admin/users/${id}/${action}`)).data),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: USERS_KEY });
      void queryClient.invalidateQueries({ queryKey: STATS_KEY });
    },
  });
}
export const useSuspendUser = () => useAdminUserAction('suspend');
export const useActivateUser = () => useAdminUserAction('activate');

const defaultListSchema = z.array(defaultCategorySchema);

export const useDefaultCategories = () =>
  useQuery({
    queryKey: DEFAULTS_KEY,
    queryFn: async () =>
      defaultListSchema.parse((await apiClient.get('/admin/default-categories')).data),
  });

function useDefaultCategoryMutation<Input>(mutationFn: (input: Input) => Promise<void>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => void queryClient.invalidateQueries({ queryKey: DEFAULTS_KEY }),
  });
}

export const useCreateDefaultCategory = () =>
  useDefaultCategoryMutation(async (input: CreateCategoryInput) => {
    await apiClient.post('/admin/default-categories', input);
  });

export const useUpdateDefaultCategory = () =>
  useDefaultCategoryMutation(async ({ id, ...input }: UpdateCategoryInput & { id: string }) => {
    await apiClient.patch(`/admin/default-categories/${id}`, input);
  });

export const useDeleteDefaultCategory = () =>
  useDefaultCategoryMutation(async (id: string) => {
    await apiClient.delete(`/admin/default-categories/${id}`);
  });
