'use client';

import { useState } from 'react';
import { ChannelFormDialog } from '@/components/channels/channel-form-dialog';
import { ErrorState } from '@/components/common/error-state';
import { Dialog } from '@/components/ui/dialog';
import { Option, OptionList } from '@/components/ui/option-list';
import { ListCardSkeleton, Loading } from '@/components/ui/skeleton';
import { useChannels } from '@/lib/api/payment-channels';
import { cn } from '@/lib/utils';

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
        <p className="px-4 py-1 text-center text-[13px] leading-snug text-ink-secondary">
          ยังไม่มีช่องทางจ่าย
        </p>
      )}
      {/* Stitch: แถวสุดท้ายของรายการ Plex 14 สี blue-600 "+" เป็นตัวอักษร */}
      <button
        type="button"
        onClick={() => setIsAdding(true)}
        className={cn(
          'flex min-h-11 w-full cursor-pointer items-center px-4 py-2 text-left text-sm text-primary',
          'hover:bg-paper focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ink',
          channels.data?.length !== 0 && 'border-t border-border',
        )}
      >
        <span aria-hidden>+&nbsp;</span>เพิ่มช่องทาง
      </button>
      {isAdding && (
        <ChannelFormDialog
          onClose={() => setIsAdding(false)}
          onSaved={(channel) => select(channel.id)}
        />
      )}
    </Dialog>
  );
}
