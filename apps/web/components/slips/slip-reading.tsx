import { LoaderCircle } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { SlipImg } from './slip-picture';
import type { SlipImage } from './use-slip-image';

/** ตาม frame Reading ไม่มีปุ่ม (design-system 8.7 #10) */
export const SlipReading = ({ image }: { image: SlipImage }) => (
  <div className="flex flex-1 flex-col items-center justify-center gap-6 py-6">
    <Card className="w-48 p-2">
      <SlipImg image={image} alt="รูปสลิป" className="h-56 w-full" />
    </Card>
    <div role="status" aria-live="polite" className="flex flex-col items-center gap-3 text-center">
      <span className="flex size-8 items-center justify-center rounded-md border-2 border-ink bg-card shadow-hard-xs">
        <LoaderCircle
          aria-hidden
          className="size-6 shrink-0 animate-spin text-primary"
          strokeWidth={2.5}
        />
      </span>
      <div className="flex flex-col gap-1">
        <h2 className="font-heading text-headline font-semibold">กำลังอ่านสลิป...</h2>
        <p className="text-sm text-pretty text-ink-secondary">
          AI กำลังดึงยอดเงิน วันที่ และรายละเอียดให้คุณ
        </p>
      </div>
    </div>
  </div>
);
