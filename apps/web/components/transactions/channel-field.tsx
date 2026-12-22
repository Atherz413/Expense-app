'use client';

import type { PaymentChannel } from '@expense/shared';
import { ChevronDown, Wallet } from 'lucide-react';
import { useState } from 'react';
import { PickerField } from '@/components/ui/picker-field';
import { useChannels } from '@/lib/api/payment-channels';
import { ChooseChannelDialog } from './choose-channel-dialog';

type ChannelFieldProps = {
  value: string | null;
  onChange: (channelId: string | null) => void;
  error?: string;
  /** ช่องทางเดิมของรายการที่กำลังแก้ ใช้แสดงชื่อระหว่างที่ยังโหลดไม่เสร็จ */
  current?: PaymentChannel;
};

export function ChannelField({ value, onChange, error, current }: ChannelFieldProps) {
  const [isOpen, setIsOpen] = useState(false);
  const channels = useChannels();
  const chosen = [...(channels.data ?? []), ...(current ? [current] : [])].find(
    (channel) => channel.id === value,
  );
  return (
    <>
      <PickerField
        label="ช่องทางชำระเงิน"
        optional
        icon={Wallet}
        endIcon={ChevronDown}
        value={chosen?.name ?? 'ไม่ระบุ'}
        onOpen={() => setIsOpen(true)}
        error={error}
      />
      <ChooseChannelDialog
        open={isOpen}
        onClose={() => setIsOpen(false)}
        value={value}
        onSelect={onChange}
      />
    </>
  );
}
