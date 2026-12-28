'use client';

import type { LineLink } from '@expense/shared';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ErrorState } from '@/components/common/error-state';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Loading, Skeleton } from '@/components/ui/skeleton';
import { StatusBadge } from '@/components/ui/status-badge';
import { showErrorToast, showSuccessToast } from '@/components/ui/toast';
import { toSubmitFailure } from '@/lib/api/errors';
import { useLineLink, useRequestLineCode, useUnlinkLine } from '@/lib/api/line';

const TITLE = 'แจ้งเตือนทาง LINE';
const MINUTE_MS = 60_000;

/** ผูกและยกเลิกการผูก LINE (spec ข้อ 10 F2) */
export function LineCard() {
  const { data: link, isError, refetch, dataUpdatedAt } = useLineLink();
  useLinkedToast(link);

  if (!link) {
    return isError ? (
      <ErrorState
        description="ไม่สามารถดึงสถานะ LINE ได้ กรุณาลองใหม่อีกครั้ง"
        onRetry={() => void refetch()}
      />
    ) : (
      <LineCardSkeleton />
    );
  }
  return (
    <Card role="region" aria-label={TITLE} className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-heading text-headline font-semibold">{TITLE}</h2>
        {link.isLinked ? (
          <StatusBadge tone="success">ผูกแล้ว</StatusBadge>
        ) : (
          link.isAvailable && <StatusBadge tone="neutral">ยังไม่ผูก</StatusBadge>
        )}
      </div>
      <LineCardBody link={link} checkedAt={dataUpdatedAt} />
    </Card>
  );
}

function LineCardBody({ link, checkedAt }: { link: LineLink; checkedAt: number }) {
  // ปิด LINE ที่เซิร์ฟเวอร์แล้วยังต้องยกเลิกการผูกเดิมได้
  if (link.isLinked) return <UnlinkButton />;
  if (!link.isAvailable || !link.addFriendUrl) {
    return <p className="text-sm text-ink-secondary">ยังไม่เปิดให้ใช้</p>;
  }
  return <LinkSteps addFriendUrl={link.addFriendUrl} code={link.code} checkedAt={checkedAt} />;
}

type LinkStepsProps = {
  addFriendUrl: string;
  code: LineLink['code'];
  /** เวลาที่ถามสถานะล่าสุด ใช้นับนาทีที่เหลือ (ระหว่างมีรหัสถามทุก 3 วินาที) */
  checkedAt: number;
};

function LinkSteps({ addFriendUrl, code, checkedAt }: LinkStepsProps) {
  const requestCode = useRequestLineCode();
  // api ตอบแค่ว่าไม่มีรหัสที่ใช้ได้ ต้องจำเองว่าเคยมี จึงบอกได้ว่าหมดอายุ
  const [hadCode, setHadCode] = useState(false);
  if (code && !hadCode) setHadCode(true);

  return (
    <ol className="flex flex-col gap-4">
      <Step number={1}>
        {/* เปิดแยก หน้านี้จะได้ยังอยู่ให้กลับมาขอรหัส */}
        <ButtonLink
          variant="secondary"
          href={addFriendUrl}
          target="_blank"
          rel="noreferrer"
          className="w-full"
        >
          เพิ่มเพื่อน LINE
        </ButtonLink>
      </Step>
      <Step number={2}>
        <Button
          className="w-full"
          loading={requestCode.isPending}
          loadingText="กำลังขอรหัส..."
          onClick={() => requestCode.mutate(undefined, { onError: showFailure })}
        >
          ขอรหัสผูก LINE
        </Button>
        <div aria-live="polite">
          {code && (
            <div className="mt-3 flex flex-col items-center gap-1 rounded-md border-2 border-ink bg-background p-3">
              <span className="font-heading text-display font-bold tracking-widest tabular-nums">
                {code.value}
              </span>
              <span className="text-xs text-ink-secondary tabular-nums">
                หมดอายุใน {minutesLeft(code.expiresAt, checkedAt)} นาที
              </span>
            </div>
          )}
          {!code && hadCode && <p className="mt-3 text-sm">รหัสหมดอายุแล้ว กรุณาขอรหัสใหม่</p>}
        </div>
      </Step>
      {code && (
        <Step number={3}>
          <p className="font-heading text-title font-semibold">พิมพ์รหัสนี้ในแชท LINE</p>
        </Step>
      )}
    </ol>
  );
}

function Step({ number, children }: { number: number; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-ink font-heading text-xs font-medium text-paper tabular-nums">
        {number}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </li>
  );
}

function UnlinkButton() {
  const unlink = useUnlinkLine();

  async function handleUnlink() {
    try {
      await unlink.mutateAsync();
      showSuccessToast('ยกเลิกการผูก LINE แล้ว');
    } catch (error) {
      showFailure(error);
    }
  }

  return (
    <Button
      variant="secondary"
      loading={unlink.isPending}
      loadingText="กำลังยกเลิก..."
      onClick={() => void handleUnlink()}
    >
      ยกเลิกการผูก
    </Button>
  );
}

const LineCardSkeleton = () => (
  <Loading>
    <Card className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-6 w-16" />
      </div>
      <Skeleton className="h-10" />
      <Skeleton className="h-12" />
    </Card>
  </Loading>
);

/** บอกเมื่อพิมพ์รหัสในแชทสำเร็จ แต่ไม่บอกตอนเปิดหน้ามาแล้วผูกอยู่ก่อน */
function useLinkedToast(link: LineLink | undefined) {
  const isWaiting = useRef(false);
  useEffect(() => {
    if (link?.isLinked && isWaiting.current) showSuccessToast('ผูก LINE แล้ว');
    isWaiting.current = Boolean(link?.code);
  }, [link]);
}

/** api ยังส่งรหัสมา = ยังใช้ได้ จึงไม่ต่ำกว่า 1 แม้นาฬิกาของเครื่องเดินเร็ว */
const minutesLeft = (expiresAt: string, now: number) =>
  Math.max(1, Math.ceil((new Date(expiresAt).getTime() - now) / MINUTE_MS));

const showFailure = (error: unknown) => showErrorToast(toSubmitFailure(error).message);
