'use client';

import type { Category, TransactionType } from '@expense/shared';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ListRow } from '@/components/ui/list-row';
import { RowMenu } from '@/components/ui/row-menu';
import { SegmentedToggle } from '@/components/ui/segmented-toggle';
import { useCategories } from '@/lib/api/categories';
import { TYPE_OPTIONS } from '@/lib/labels';
import { CategoryFormDialog } from './category-form-dialog';
import { CategoryGroups } from './category-groups';
import { DeleteCategoryDialog } from './delete-category-dialog';

type OpenDialog = { kind: 'add' } | { kind: 'edit' | 'delete'; category: Category };

export function CategoryList() {
  const categories = useCategories();
  const [type, setType] = useState<TransactionType>('EXPENSE');
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const closeDialog = () => setDialog(null);

  return (
    <>
      {/* Stitch เขียน "+" เป็นตัวอักษร ไม่ใช่ไอคอน */}
      <Button onClick={() => setDialog({ kind: 'add' })}>
        <span aria-hidden className="-mr-1">
          +
        </span>
        เพิ่มหมวด
      </Button>
      <SegmentedToggle label="ประเภท" options={TYPE_OPTIONS} value={type} onChange={setType} />

      <CategoryGroups
        query={categories}
        type={type}
        errorDescription="ไม่สามารถดึงรายการหมวดได้ กรุณาลองใหม่อีกครั้ง"
        incomeHeading
        renderRow={(category) => (
          <CategoryRow
            key={category.id}
            category={category}
            onEdit={() => setDialog({ kind: 'edit', category })}
            onDelete={() => setDialog({ kind: 'delete', category })}
          />
        )}
      />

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

/** Stitch: ชื่อในแถว Kanit 600 16 / 22 (ใช้กับหน้าช่องทางจ่ายด้วย) */
export const ROW_NAME_CLASS = 'min-w-0 font-heading text-title font-semibold break-words';

type CategoryRowProps = { category: Category; onEdit: () => void; onDelete: () => void };

/** "ไม่ระบุหมวด" แก้และลบไม่ได้ จึงแตะไม่ได้และไม่มีเมนู (spec ข้อ 8) */
function CategoryRow({ category, onEdit, onDelete }: CategoryRowProps) {
  const { name, isProtected } = category;
  return (
    <ListRow
      onPress={isProtected ? undefined : onEdit}
      menu={!isProtected && <RowMenu label={name} onEdit={onEdit} onDelete={onDelete} />}
    >
      <span className={ROW_NAME_CLASS}>{name}</span>
    </ListRow>
  );
}
