'use client';

import { formatDate, formatMoney, type RecurringItemDetail } from '@expense/shared';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ListCard, ListRow, RowText } from '@/components/ui/list-row';
import { transactionHref } from '@/lib/history-path';
import { NotChargedDialog } from './not-charged-dialog';
import { RoundBadge } from './recurring-badges';

type PastRound = RecurringItemDetail['history'][number];

/** รอบที่จบแล้ว ใหม่ไปเก่า / ยังไม่มีรอบที่จบ → ไม่แสดงส่วนนี้ */
export function RoundHistory({ item }: { item: RecurringItemDetail }) {
  const [notCharged, setNotCharged] = useState<(PastRound & { amount: string }) | null>(null);
  if (item.history.length === 0) return null;
  // แก้กลับได้เฉพาะรอบล่าสุดที่ระบบลงให้ (spec ข้อ 10 F2)
  const undoable =
    item.mode === 'AUTO' ? item.history.find(({ status }) => status === 'PAID') : undefined;
  return (
    <section aria-label="ประวัติรอบที่ผ่านมา" className="flex flex-col gap-2">
      <h2 className="px-1 font-heading text-title font-semibold">ประวัติรอบที่ผ่านมา</h2>
      <ListCard>
        {item.history.map((round) => {
          const { amount } = round;
          const badge = <RoundBadge status={round.status} />;
          const canUndo = round === undoable && amount !== null;
          return (
            <ListRow
              key={round.id}
              // รอบที่ข้ามไม่มีรายการให้เปิดดู
              href={round.transactionId ? transactionHref(round.transactionId) : undefined}
              alignTop={canUndo}
              menu={
                canUndo && (
                  <span className="flex flex-col items-end gap-2 py-3">
                    {badge}
                    <Button variant="small" onClick={() => setNotCharged({ ...round, amount })}>
                      ไม่ได้ตัด
                    </Button>
                  </span>
                )
              }
            >
              <RowText
                title={<span className="tabular-nums">{formatDate(round.dueDate)}</span>}
                detail={
                  <span className="tabular-nums">
                    {amount === null ? 'ไม่ได้ลงบัญชี' : formatMoney(amount)}
                  </span>
                }
              />
              {!canUndo && badge}
            </ListRow>
          );
        })}
      </ListCard>
      {notCharged && (
        <NotChargedDialog name={item.name} round={notCharged} onClose={() => setNotCharged(null)} />
      )}
    </section>
  );
}
