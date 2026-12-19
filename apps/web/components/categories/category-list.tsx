'use client';

import type { Category, TransactionType } from '@expense/shared';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { ErrorState } from '@/components/common/error-state';
import { Button } from '@/components/ui/button';
import { ListCard, ListRow } from '@/components/ui/list-row';
import { RowMenu } from '@/components/ui/row-menu';
import { SegmentedToggle } from '@/components/ui/segmented-toggle';
import { ListCardSkeleton, Loading } from '@/components/ui/skeleton';
import { useCategories } from '@/lib/api/categories';
import { COST_TYPE_OPTIONS, TYPE_OPTIONS } from '@/lib/labels';
import { CategoryFormDialog } from './category-form-dialog';
import { DeleteCategoryDialog } from './delete-category-dialog';

type OpenDialog = { kind: 'add' } | { kind: 'edit' | 'delete'; category: Category };

export function CategoryList() {
  const categories = useCategories();
  const [type, setType] = useState<TransactionType>('EXPENSE');
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const closeDialog = () => setDialog(null);

  return (
    <>
      <Button onClick={() => setDialog({ kind: 'add' })}>
        <Plus aria-hidden className="size-5" />
        เพิ่มหมวด
      </Button>
      <SegmentedToggle label="ประเภท" options={TYPE_OPTIONS} value={type} onChange={setType} />

      {categories.data ? (
        groupsOf(categories.data, type).map((group) => (
          <section key={group.title} aria-label={group.title}>
            <h2 className="mb-2 font-heading text-[17px] leading-normal font-semibold">
              {group.title}
            </h2>
            <ListCard>
              {group.categories.map((category) => (
                <CategoryRow
                  key={category.id}
                  category={category}
                  onEdit={() => setDialog({ kind: 'edit', category })}
                  onDelete={() => setDialog({ kind: 'delete', category })}
                />
              ))}
            </ListCard>
          </section>
        ))
      ) : categories.isError ? (
        <ErrorState
          description="ไม่สามารถดึงรายการหมวดได้ กรุณาลองใหม่อีกครั้ง"
          onRetry={() => void categories.refetch()}
        />
      ) : (
        <Loading className="flex flex-col gap-6">
          <ListCardSkeleton rows={4} />
          <ListCardSkeleton rows={5} />
        </Loading>
      )}

      {(dialog?.kind === 'add' || dialog?.kind === 'edit') && (
        <CategoryFormDialog
          onClose={closeDialog}
          initialType={type}
          category={dialog.kind === 'edit' ? dialog.category : undefined}
        />
      )}
      {dialog?.kind === 'delete' && (
        <DeleteCategoryDialog
          category={dialog.category}
          categories={categories.data ?? []}
          onClose={closeDialog}
        />
      )}
    </>
  );
}

type CategoryRowProps = { category: Category; onEdit: () => void; onDelete: () => void };

/** "ไม่ระบุหมวด" แก้และลบไม่ได้ จึงแตะไม่ได้และไม่มีเมนู (spec ข้อ 8) */
function CategoryRow({ category, onEdit, onDelete }: CategoryRowProps) {
  const { name, isProtected } = category;
  return (
    <ListRow
      onPress={isProtected ? undefined : onEdit}
      menu={!isProtected && <RowMenu label={name} onEdit={onEdit} onDelete={onDelete} />}
    >
      <span className="min-w-0 font-semibold break-words">{name}</span>
    </ListRow>
  );
}

function groupsOf(categories: Category[], type: TransactionType) {
  const ofType = categories.filter((category) => category.type === type);
  if (type === 'INCOME') return [{ title: 'รายรับ', categories: ofType }];
  return COST_TYPE_OPTIONS.map(({ value, label }) => ({
    title: label,
    categories: ofType.filter((category) => category.costType === value),
  })).filter((group) => group.categories.length > 0);
}
