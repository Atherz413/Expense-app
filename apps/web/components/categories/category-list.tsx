'use client';

import type { Category, TransactionType } from '@expense/shared';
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
      {/* Stitch เขียน "+" เป็นตัวอักษร ไม่ใช่ไอคอน */}
      <Button onClick={() => setDialog({ kind: 'add' })}>
        <span aria-hidden className="-mr-1">
          +
        </span>
        เพิ่มหมวด
      </Button>
      <SegmentedToggle label="ประเภท" options={TYPE_OPTIONS} value={type} onChange={setType} />

      {categories.data ? (
        groupsOf(categories.data, type).map((group) => (
          <section key={group.title} aria-label={group.title} className="flex flex-col gap-2">
            <GroupHeading>{group.title}</GroupHeading>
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
        // การ์ดเดียวกลางพื้นที่ที่เหลือ (Stitch Categories — Error)
        <div className="flex flex-1 flex-col justify-center py-6">
          <ErrorState
            description="ไม่สามารถดึงรายการหมวดได้ กรุณาลองใหม่อีกครั้ง"
            onRetry={() => void categories.refetch()}
          />
        </div>
      ) : (
        // Stitch Categories — Loading: หัวกลุ่มแสดงจริง เฉพาะแถวเป็น skeleton
        <Loading className="flex flex-col gap-4">
          {(type === 'EXPENSE' ? COST_TYPE_OPTIONS : [{ label: 'รายรับ', value: 'INCOME' }]).map(
            ({ label }, index) => (
              <section key={label} className="flex flex-col gap-2">
                <GroupHeading>{label}</GroupHeading>
                <ListCardSkeleton rows={index === 0 ? 4 : 5} />
              </section>
            ),
          )}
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

/** Stitch: หัวกลุ่ม Kanit 600 16 / 22 `px 4` ห่างการ์ด 8 */
const GroupHeading = ({ children }: { children: string }) => (
  <h2 className="px-1 font-heading text-title font-semibold">{children}</h2>
);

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

function groupsOf(categories: Category[], type: TransactionType) {
  const ofType = categories.filter((category) => category.type === type);
  if (type === 'INCOME') return [{ title: 'รายรับ', categories: ofType }];
  return COST_TYPE_OPTIONS.map(({ value, label }) => ({
    title: label,
    categories: ofType.filter((category) => category.costType === value),
  })).filter((group) => group.categories.length > 0);
}
