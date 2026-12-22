'use client';

import { formatDate, type RecurringItemDetail } from '@expense/shared';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { showSuccessToast } from '@/components/ui/toast';
import { useSkipRound } from '@/lib/api/recurring';
import { PayRoundDialog } from './pay-round-dialog';
import { RoundBadge } from './recurring-badges';

type OpenRound = RecurringItemDetail['openRounds'][number];

type OpenRoundCardProps = {
  item: RecurringItemDetail;
  round: OpenRound;
  isFirst: boolean;
  isOnly: boolean;
};

/** รอบที่ยังไม่จบ 1 รอบ มีบิลค้างหลายรอบ = หลายใบ เก่าสุดก่อน */
export function OpenRoundCard({ item, round, isFirst, isOnly }: OpenRoundCardProps) {
  const [dialog, setDialog] = useState<'pay' | 'skip' | null>(null);
  const skip = useSkipRound();
  const closeDialog = () => setDialog(null);
  // AUTO ลงบัญชีให้เอง ยกเว้นบิลที่ค้างมาตั้งแต่ยังเป็น REMIND ต้องกดเอง (spec ข้อ 10 F2)
  const isAutomatic = item.mode === 'AUTO' && round.status === 'UPCOMING';
  // 🔍 รีวิว: Stitch มีแค่ "รอบปัจจุบัน" (รอบเดียว) คำตอนมีหลายรอบยังไม่ได้ตกลง
  const label = isOnly ? 'รอบปัจจุบัน' : round.status === 'OVERDUE' ? 'รอบที่ค้างจ่าย' : 'รอบถัดไป';
  const dueDate = formatDate(round.dueDate);

  return (
    <section aria-label={`${label} ${dueDate}`}>
      <Card className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col gap-1">
            <span className="text-xs text-ink-secondary">{label}</span>
            <span className="font-heading text-title font-semibold tabular-nums">{dueDate}</span>
          </div>
          <RoundBadge status={round.status} />
        </div>
        {isAutomatic ? (
          <p className="text-sm text-ink-secondary">ระบบจะลงบัญชีให้เมื่อถึงวันครบกำหนด</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 pt-1 [&>button]:h-11">
            <Button variant="secondary" onClick={() => setDialog('skip')}>
              ข้ามรอบนี้
            </Button>
            <Button variant={isFirst ? 'primary' : 'secondary'} onClick={() => setDialog('pay')}>
              จ่ายแล้ว
            </Button>
          </div>
        )}
      </Card>
      {dialog === 'pay' && <PayRoundDialog item={item} round={round} onClose={closeDialog} />}
      {dialog === 'skip' && (
        <ConfirmDialog
          open
          onClose={closeDialog}
          title="ข้ามรอบนี้?"
          description={`${item.name} · ${dueDate} · ไม่ลงบัญชีรอบนี้`}
          confirmLabel="ข้ามรอบนี้"
          evenButtons
          onConfirm={async () => {
            await skip.mutateAsync(round.id);
            showSuccessToast('ข้ามรอบแล้ว');
          }}
        />
      )}
    </section>
  );
}
