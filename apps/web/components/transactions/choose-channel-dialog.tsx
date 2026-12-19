'use client';

import { Plus } from 'lucide-react';
import { useState } from 'react';
import { ChannelFormDialog } from '@/components/channels/channel-form-dialog';
import { ErrorState } from '@/components/common/error-state';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Option, OptionList } from '@/components/ui/option-list';
import { ListCardSkeleton, Loading } from '@/components/ui/skeleton';
import { useChannels } from '@/lib/api/payment-channels';

type ChooseChannelDialogProps = {
  open: boolean;
  onClose: () => void;
  /** null = ไม่ระบุ */
  value: string | null;
  onSelect: (channelId: string | null) => void;
};

/** เพิ่มช่องทางใหม่ได้โดยไม่ออกจากฟอร์ม และเลือกให้ทันที (spec ข้อ 10 F1) */
export function ChooseChannelDialog({ open, onClose, value, onSelect }: ChooseChannelDialogProps) {
  const channels = useChannels();
  const [isAdding, setIsAdding] = useState(false);

  function select(channelId: string | null) {
    onSelect(channelId);
    onClose();
  }

  if (open && isAdding) {
    return (
      <ChannelFormDialog
        onClose={() => setIsAdding(false)}
        onSaved={(channel) => select(channel.id)}
      />
    );
  }

  return (
    <Dialog open={open} onClose={onClose} title="เลือกช่องทาง" variant="list">
      <OptionList>
        <Option selected={value === null} onSelect={() => select(null)}>
          ไม่ระบุ
        </Option>
        {channels.data?.map((channel) => (
          <Option
            key={channel.id}
            selected={channel.id === value}
            onSelect={() => select(channel.id)}
          >
            {channel.name}
          </Option>
        ))}
      </OptionList>
      {!channels.data && (
        <div className="p-4">
          {channels.isError ? (
            <ErrorState
              description="ไม่สามารถดึงช่องทางจ่ายได้ กรุณาลองใหม่อีกครั้ง"
              onRetry={() => void channels.refetch()}
            />
          ) : (
            <Loading>
              <ListCardSkeleton rows={3} />
            </Loading>
          )}
        </div>
      )}
      {channels.data?.length === 0 && (
        <p className="border-t border-border py-3 text-center text-sm text-ink-secondary">
          ยังไม่มีช่องทางจ่าย
        </p>
      )}
      <div className="border-t border-border px-4">
        <Button variant="link" onClick={() => setIsAdding(true)}>
          <Plus aria-hidden className="size-4" />
          เพิ่มช่องทาง
        </Button>
      </div>
    </Dialog>
  );
}
