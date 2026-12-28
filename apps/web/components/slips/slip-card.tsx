'use client';

import type { ReceiptDetail } from '@expense/shared';
import { ChevronRight, ZoomIn } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { SlipBadge } from './slip-badge';
import { SlipImg, SlipPicture } from './slip-picture';
import type { SlipImage } from './use-slip-image';

/** การ์ดสลิปเหนือฟอร์ม แตะแล้วเห็นรูปใหญ่ (design-system 8.7 #8 #12) */
export function SlipCard({ receipt, image }: { receipt: ReceiptDetail; image: SlipImage }) {
  const [isOpen, setIsOpen] = useState(false);
  const hasFailed = receipt.status === 'FAILED';
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setIsOpen(true)}
        className={cn(
          'flex w-full cursor-pointer items-center gap-3 rounded-md border-2 border-ink bg-card text-left shadow-hard-sm',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
          'active:translate-1 active:shadow-none',
          hasFailed ? 'p-3' : 'p-2',
        )}
      >
        <SlipImg image={image} alt="" className="size-16 shrink-0 border border-ink" />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="truncate font-heading text-title font-semibold">
            {receipt.aiMerchant ? `สลิป · ${receipt.aiMerchant}` : 'สลิป'}
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-primary">
            <ZoomIn aria-hidden className="size-3 shrink-0" />
            แตะเพื่อขยายดูสลิป
          </span>
        </span>
        {hasFailed ? (
          <SlipBadge status={receipt.status} />
        ) : (
          <ChevronRight aria-hidden className="size-4 shrink-0" />
        )}
      </button>
      <Dialog open={isOpen} onClose={() => setIsOpen(false)} title="รูปสลิป" variant="list">
        <div className="p-2">
          <SlipPicture image={image} />
        </div>
      </Dialog>
    </>
  );
}
