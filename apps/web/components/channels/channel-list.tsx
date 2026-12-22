'use client';

import type { PaymentChannel } from '@expense/shared';
import { Wallet } from 'lucide-react';
import { useState } from 'react';
import { ROW_NAME_CLASS } from '@/components/categories/category-list';
import { ConfirmDeleteDialog } from '@/components/common/confirm-delete-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { Button } from '@/components/ui/button';
import { ListCard, ListRow } from '@/components/ui/list-row';
import { RowMenu } from '@/components/ui/row-menu';
import { ListCardSkeleton, Loading } from '@/components/ui/skeleton';
import { showSuccessToast } from '@/components/ui/toast';
import { useChannels, useDeleteChannel } from '@/lib/api/payment-channels';
import { ChannelFormDialog } from './channel-form-dialog';

type OpenDialog = { kind: 'add' } | { kind: 'edit' | 'delete'; channel: PaymentChannel };

export function ChannelList() {
  const channels = useChannels();
  const deleteChannel = useDeleteChannel();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const closeDialog = () => setDialog(null);

  // Stitch: "+" เป็นตัวอักษร / กว้างเต็มทั้งในหน้าและใน empty state
  const addButton = (
    <Button className="w-full" onClick={() => setDialog({ kind: 'add' })}>
      <span aria-hidden className="-mr-1">
        +
      </span>
      เพิ่มช่องทาง
    </Button>
  );

  return (
    <>
      {channels.data?.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="ยังไม่มีช่องทางจ่าย"
          description="เพิ่มบัญชีหรือบัตรที่ใช้บ่อย เพื่อเลือกตอนบันทึก"
          action={addButton}
        />
      ) : (
        addButton
      )}

      {channels.data ? (
        channels.data.length > 0 && (
          <ListCard>
            {channels.data.map((channel) => {
              const edit = () => setDialog({ kind: 'edit', channel });
              return (
                <ListRow
                  key={channel.id}
                  onPress={edit}
                  menu={
                    <RowMenu
                      label={channel.name}
                      onEdit={edit}
                      onDelete={() => setDialog({ kind: 'delete', channel })}
                    />
                  }
                >
                  <span className={ROW_NAME_CLASS}>{channel.name}</span>
                </ListRow>
              );
            })}
          </ListCard>
        )
      ) : channels.isError ? (
        <div className="flex flex-1 flex-col justify-center py-6">
          <ErrorState
            description="ไม่สามารถดึงช่องทางจ่ายได้ กรุณาลองใหม่อีกครั้ง"
            onRetry={() => void channels.refetch()}
          />
        </div>
      ) : (
        <Loading>
          <ListCardSkeleton rows={4} />
        </Loading>
      )}

      {(dialog?.kind === 'add' || dialog?.kind === 'edit') && (
        <ChannelFormDialog
          onClose={closeDialog}
          channel={dialog.kind === 'edit' ? dialog.channel : undefined}
        />
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDeleteDialog
          open
          onClose={closeDialog}
          title={`ลบช่องทาง ${dialog.channel.name}?`}
          description="รายการที่ใช้ช่องทางนี้จะเปลี่ยนเป็นไม่ระบุช่องทาง"
          confirmLabel="ลบช่องทาง"
          onConfirm={async () => {
            await deleteChannel.mutateAsync(dialog.channel.id);
            showSuccessToast('ลบช่องทางแล้ว');
          }}
        />
      )}
    </>
  );
}
