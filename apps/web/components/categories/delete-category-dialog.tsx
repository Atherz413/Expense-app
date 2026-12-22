'use client';

import type { Category, CategoryUsage } from '@expense/shared';
import { useState } from 'react';
import { ConfirmDeleteDialog } from '@/components/common/confirm-delete-dialog';
import { ErrorState } from '@/components/common/error-state';
import { SelectField } from '@/components/ui/select';
import { Loading, Skeleton } from '@/components/ui/skeleton';
import { showSuccessToast } from '@/components/ui/toast';
import { useCategoryUsage, useDeleteCategory } from '@/lib/api/categories';

type DeleteCategoryDialogProps = {
  category: Category;
  categories: Category[];
  onClose: () => void;
};

/** มีรายการอยู่ → เลือกหมวดปลายทาง ไม่มี → ยืนยันธรรมดา (spec ข้อ 8) */
export function DeleteCategoryDialog({ category, categories, onClose }: DeleteCategoryDialogProps) {
  const usage = useCategoryUsage(category.id);
  const deleteCategory = useDeleteCategory();
  const destinations = categories
    .filter((item) => item.type === category.type && item.id !== category.id)
    .sort((a, b) => Number(b.isProtected) - Number(a.isProtected));
  const [moveToId, setMoveToId] = useState(destinations[0]?.id ?? '');
  const isUsed = usage.data && usage.data.transactionCount + usage.data.recurringItemCount > 0;

  return (
    <ConfirmDeleteDialog
      open
      onClose={onClose}
      title={`ลบหมวด ${category.name}?`}
      confirmLabel={isUsed ? 'ลบและย้ายรายการ' : 'ลบหมวด'}
      disabled={!usage.data}
      onConfirm={async () => {
        await deleteCategory.mutateAsync({ id: category.id, moveToId });
        showSuccessToast('ลบหมวดแล้ว');
      }}
      description={
        usage.data ? (
          <>
            <p>{describeUsage(usage.data)}</p>
            {isUsed && (
              <div className="mt-4 text-foreground">
                {/* Stitch: คำว่า "ย้ายไปที่:" อยู่ในช่องเลือก ไม่มี label แยก */}
                <SelectField
                  label="ย้ายไปที่"
                  hideLabel
                  value={moveToId}
                  onChange={setMoveToId}
                  options={destinations.map(({ id, name }) => ({
                    value: id,
                    label: `ย้ายไปที่: ${name}`,
                  }))}
                />
              </div>
            )}
          </>
        ) : usage.isError ? (
          <ErrorState
            description="ไม่สามารถนับรายการในหมวดนี้ได้ กรุณาลองใหม่อีกครั้ง"
            onRetry={() => void usage.refetch()}
          />
        ) : (
          <Loading className="py-1">
            <Skeleton className="w-56" />
          </Loading>
        )
      }
    />
  );
}

function describeUsage({ transactionCount, recurringItemCount }: CategoryUsage): string {
  const recurring = `รายการประจำ ${recurringItemCount} รายการ`;
  if (transactionCount && recurringItemCount) {
    return `มี ${transactionCount} รายการ และ${recurring}ที่จะถูกย้าย`;
  }
  if (transactionCount) return `มี ${transactionCount} รายการที่จะถูกย้าย`;
  if (recurringItemCount) return `มี${recurring}ที่จะถูกย้าย`;
  return 'ไม่มีรายการในหมวดนี้';
}
