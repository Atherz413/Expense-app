'use client';

import type { TransactionType } from '@expense/shared';
import { ErrorState } from '@/components/common/error-state';
import { Dialog } from '@/components/ui/dialog';
import { Option, OptionList } from '@/components/ui/option-list';
import { ListCardSkeleton, Loading } from '@/components/ui/skeleton';
import { useCategories } from '@/lib/api/categories';

type ChooseCategoryDialogProps = {
  open: boolean;
  onClose: () => void;
  type: TransactionType;
  value: string;
  onSelect: (categoryId: string) => void;
};

/** ไม่มี "ไม่ระบุหมวด" ให้เลือก (spec ข้อ 8) */
export function ChooseCategoryDialog({
  open,
  onClose,
  type,
  value,
  onSelect,
}: ChooseCategoryDialogProps) {
  const categories = useCategories();
  return (
    <Dialog open={open} onClose={onClose} title="เลือกหมวด" variant="list">
      {categories.data ? (
        <OptionList>
          {categories.data
            .filter((category) => category.type === type && !category.isProtected)
            .map((category) => (
              <Option
                key={category.id}
                selected={category.id === value}
                onSelect={() => {
                  onSelect(category.id);
                  onClose();
                }}
              >
                {category.name}
              </Option>
            ))}
        </OptionList>
      ) : (
        <div className="p-4">
          {categories.isError ? (
            <ErrorState
              description="ไม่สามารถดึงรายการหมวดได้ กรุณาลองใหม่อีกครั้ง"
              onRetry={() => void categories.refetch()}
            />
          ) : (
            <Loading>
              <ListCardSkeleton rows={5} />
            </Loading>
          )}
        </div>
      )}
    </Dialog>
  );
}
