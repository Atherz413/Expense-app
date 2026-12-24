'use client';

import type { DefaultCategory, TransactionType } from '@expense/shared';
import { Tags } from 'lucide-react';
import { useState } from 'react';
import { ROW_NAME_CLASS } from '@/components/categories/category-list';
import { CategoryFormDialogBase } from '@/components/categories/category-form-dialog';
import { CategoryGroups } from '@/components/categories/category-groups';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { Button } from '@/components/ui/button';
import { ListRow } from '@/components/ui/list-row';
import { RowMenu } from '@/components/ui/row-menu';
import { SegmentedToggle } from '@/components/ui/segmented-toggle';
import { showSuccessToast } from '@/components/ui/toast';
import {
  useCreateDefaultCategory,
  useDefaultCategories,
  useDeleteDefaultCategory,
  useUpdateDefaultCategory,
} from '@/lib/api/admin';
import { TYPE_OPTIONS } from '@/lib/labels';

type OpenDialog = { kind: 'add' } | { kind: 'edit' | 'delete'; category: DefaultCategory };

const COPY = {
  addTitle: 'เพิ่มหมวดตั้งต้น',
  editTitle: 'แก้ไขหมวดตั้งต้น',
  addLabel: 'เพิ่มหมวดตั้งต้น',
  addedToast: 'เพิ่มหมวดตั้งต้นแล้ว',
  placeholder: 'เช่น ขนม, ค่าเดินทาง, เงินเดือน',
};

/** หมวดตั้งต้นของผู้ใช้ที่สมัครใหม่ ไม่แบ่งหน้า (Stitch Admin Default Categories, spec ข้อ 8) */
export function DefaultCategoryList() {
  const defaults = useDefaultCategories();
  const create = useCreateDefaultCategory();
  const update = useUpdateDefaultCategory();
  const [type, setType] = useState<TransactionType>('EXPENSE');
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const closeDialog = () => setDialog(null);
  const typeLabel = TYPE_OPTIONS.find((option) => option.value === type)?.label ?? '';

  return (
    <>
      {/* Stitch เขียน "+" เป็นตัวอักษร ไม่ใช่ไอคอน */}
      <Button onClick={() => setDialog({ kind: 'add' })}>
        <span aria-hidden className="-mr-1">
          +
        </span>
        เพิ่มหมวดตั้งต้น
      </Button>
      <SegmentedToggle label="ประเภท" options={TYPE_OPTIONS} value={type} onChange={setType} />

      <CategoryGroups
        query={defaults}
        type={type}
        errorDescription="ไม่สามารถดึงหมวดตั้งต้นได้ กรุณาลองใหม่อีกครั้ง"
        incomeHeading={false}
        renderRow={(category) => (
          <ListRow
            key={category.id}
            onPress={() => setDialog({ kind: 'edit', category })}
            menu={
              <RowMenu
                label={category.name}
                onEdit={() => setDialog({ kind: 'edit', category })}
                onDelete={() => setDialog({ kind: 'delete', category })}
              />
            }
          >
            <span className={ROW_NAME_CLASS}>{category.name}</span>
          </ListRow>
        )}
        // ลบจนหมดประเภทได้ ปุ่มเพิ่มอยู่บนสุดแล้ว (spec ข้อ 10 Admin, design-system 8.8 #8)
        empty={
          <EmptyState
            icon={Tags}
            title={`ยังไม่มีหมวดตั้งต้น${typeLabel}`}
            description={'ผู้ใช้ที่สมัครใหม่จะมีแค่ "ไม่ระบุหมวด" ของประเภทนี้'}
            action={null}
          />
        }
      />

      {(dialog?.kind === 'add' || dialog?.kind === 'edit') && (
        <CategoryFormDialogBase
          onClose={closeDialog}
          initialType={type}
          category={dialog.kind === 'edit' ? dialog.category : undefined}
          save={{
            create: (input) => create.mutateAsync(input),
            update: (id, input) => update.mutateAsync({ id, ...input }),
          }}
          copy={COPY}
        />
      )}
      {dialog?.kind === 'delete' && (
        <DeleteDefaultCategoryDialog category={dialog.category} onClose={closeDialog} />
      )}
    </>
  );
}

function DeleteDefaultCategoryDialog({
  category,
  onClose,
}: {
  category: DefaultCategory;
  onClose: () => void;
}) {
  const remove = useDeleteDefaultCategory();
  return (
    <ConfirmDialog
      open
      onClose={onClose}
      title={`ลบหมวดตั้งต้น ${category.name}?`}
      description="มีผลกับผู้ใช้ที่สมัครใหม่เท่านั้น"
      confirmLabel="ลบหมวดตั้งต้น"
      confirmVariant="danger"
      loadingText="กำลังลบ..."
      onConfirm={async () => {
        await remove.mutateAsync(category.id);
        showSuccessToast('ลบหมวดตั้งต้นแล้ว');
      }}
    />
  );
}
