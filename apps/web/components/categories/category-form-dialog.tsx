'use client';

import { type Category, createCategorySchema, type TransactionType } from '@expense/shared';
import { useWatch } from 'react-hook-form';
import { useSubmitForm } from '@/components/forms/use-submit-form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { fieldLabelClass } from '@/components/ui/field';
import { ToggleField } from '@/components/ui/segmented-toggle';
import { TextField } from '@/components/ui/text-field';
import { showSuccessToast } from '@/components/ui/toast';
import { useCreateCategory, useUpdateCategory } from '@/lib/api/categories';
import { toSubmitFailure } from '@/lib/api/errors';
import { COST_TYPE_OPTIONS, TYPE_OPTIONS } from '@/lib/labels';
import { cn } from '@/lib/utils';

type CategoryFormDialogProps = {
  onClose: () => void;
  /** ประเภทตั้งต้นตอนเพิ่มหมวด */
  initialType: TransactionType;
  /** ไม่ใส่ = เพิ่มหมวดใหม่ */
  category?: Category;
};

export function CategoryFormDialog({ onClose, initialType, category }: CategoryFormDialogProps) {
  const create = useCreateCategory();
  const update = useUpdateCategory();
  const { form, onSubmit, isPending, errorOf, fieldProps } = useSubmitForm({
    schema: createCategorySchema,
    defaultValues: {
      name: category?.name ?? '',
      type: category?.type ?? initialType,
      // Stitch Add Category เลือก "คงที่" ไว้ก่อน แต่ให้ผู้ใช้เลือกเอง กันหมวดเข้ากลุ่มผิดโดยไม่ตั้งใจ (ผู้ใช้รับ 22 Dec 2026)
      costType: category?.costType ?? null,
    },
    submit: async (input) => {
      try {
        if (category) {
          const { name, costType } = input;
          await update.mutateAsync({ id: category.id, name, costType });
        } else {
          await create.mutateAsync({ costType: null, ...input });
        }
      } catch (error) {
        return toSubmitFailure(error);
      }
      showSuccessToast(category ? 'บันทึกการแก้ไขแล้ว' : 'เพิ่มหมวดแล้ว');
      onClose();
      return { ok: true };
    },
  });
  const { name, type, costType } = useWatch({ control: form.control });

  return (
    <Dialog open onClose={onClose} title={category ? 'แก้ไขหมวด' : 'เพิ่มหมวด'} locked={isPending}>
      <form noValidate onSubmit={onSubmit} className="mt-4 flex flex-col gap-4">
        <TextField
          label="ชื่อหมวด"
          placeholder="เช่น ของสะสม"
          autoComplete="off"
          counter={`${name?.length ?? 0} / 30`}
          {...fieldProps('name')}
        />
        {category ? (
          // Stitch Edit Category: ป้ายและค่า Kanit 600 16 / 22 คำอธิบาย Plex 12
          <div className="flex flex-col gap-1">
            <div className={cn('flex justify-between', fieldLabelClass)}>
              <span>ประเภท</span>
              <span>{TYPE_OPTIONS.find((option) => option.value === category.type)?.label}</span>
            </div>
            <p className="text-xs font-medium text-ink-secondary">เปลี่ยนประเภทหลังสร้างไม่ได้</p>
          </div>
        ) : (
          <ToggleField
            label="ประเภท"
            options={TYPE_OPTIONS}
            value={type ?? initialType}
            onChange={(value) => form.setValue('type', value)}
          />
        )}
        {type === 'EXPENSE' && (
          <ToggleField
            label="กลุ่มค่าใช้จ่าย"
            options={COST_TYPE_OPTIONS}
            value={costType ?? null}
            onChange={(value) => {
              form.setValue('costType', value);
              form.clearErrors('costType');
            }}
            error={errorOf('costType')}
          />
        )}
        <DialogActions className="mt-1">
          <Button variant="secondary" disabled={isPending} onClick={onClose}>
            ยกเลิก
          </Button>
          <Button type="submit" loading={isPending} loadingText="กำลังบันทึก...">
            {category ? 'บันทึกการแก้ไข' : 'เพิ่มหมวด'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
