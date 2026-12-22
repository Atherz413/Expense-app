'use client';

import { type PaymentChannel, paymentChannelInputSchema } from '@expense/shared';
import { useWatch } from 'react-hook-form';
import { useSubmitForm } from '@/components/forms/use-submit-form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { TextField } from '@/components/ui/text-field';
import { showSuccessToast } from '@/components/ui/toast';
import { toSubmitFailure } from '@/lib/api/errors';
import { useCreateChannel, useUpdateChannel } from '@/lib/api/payment-channels';

type ChannelFormDialogProps = {
  onClose: () => void;
  /** ไม่ใส่ = เพิ่มช่องทางใหม่ */
  channel?: PaymentChannel;
  /** เรียกก่อนปิด ใช้เลือกช่องทางที่เพิ่งสร้างในฟอร์ม */
  onSaved?: (channel: PaymentChannel) => void;
};

/** ใช้ทั้งหน้าช่องทางจ่าย และ "+ เพิ่มช่องทาง" ในฟอร์ม */
export function ChannelFormDialog({ onClose, channel, onSaved }: ChannelFormDialogProps) {
  const create = useCreateChannel();
  const update = useUpdateChannel();
  const { form, onSubmit, isPending, fieldProps } = useSubmitForm({
    schema: paymentChannelInputSchema,
    defaultValues: { name: channel?.name ?? '' },
    submit: async (input) => {
      try {
        const saved = channel
          ? await update.mutateAsync({ id: channel.id, ...input })
          : await create.mutateAsync(input);
        onSaved?.(saved);
      } catch (error) {
        return toSubmitFailure(error);
      }
      showSuccessToast(channel ? 'บันทึกการแก้ไขแล้ว' : 'เพิ่มช่องทางแล้ว');
      onClose();
      return { ok: true };
    },
  });
  const name = useWatch({ control: form.control, name: 'name' });

  return (
    <Dialog open onClose={onClose} title={channel ? 'แก้ไขช่องทาง' : 'เพิ่มช่องทาง'} locked={isPending}>
      <form noValidate onSubmit={onSubmit} className="mt-4 flex flex-col gap-4">
        <TextField
          label="ชื่อช่องทาง"
          placeholder="เช่น KBank, บัตรเครดิต, เงินสด"
          autoComplete="off"
          counter={`${name.length} / 30`}
          {...fieldProps('name')}
        />
        <DialogActions className="mt-1" even={!channel}>
          <Button variant="secondary" disabled={isPending} onClick={onClose}>
            ยกเลิก
          </Button>
          <Button type="submit" loading={isPending} loadingText="กำลังบันทึก...">
            {channel ? 'บันทึกการแก้ไข' : 'เพิ่มช่องทาง'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
