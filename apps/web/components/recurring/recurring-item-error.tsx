import { FileQuestion } from 'lucide-react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { ButtonLink } from '@/components/ui/button';
import { statusOf } from '@/lib/api/errors';
import { RECURRING_PATH } from '@/lib/nav-items';

/** 400 = id ใน URL ผิดรูปแบบ */
export const isNotFound = (error: unknown) => [400, 404].includes(statusOf(error) ?? 0);

/** เปิดรายการประจำไม่ได้: ไม่มีรายการนี้ หรือโหลดไม่สำเร็จ */
export function RecurringItemError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  if (isNotFound(error)) {
    return (
      <EmptyState
        icon={FileQuestion}
        title="ไม่พบรายการประจำนี้"
        description="รายการอาจถูกลบไปแล้ว"
        action={
          <ButtonLink variant="secondary" href={RECURRING_PATH}>
            กลับไปรายการประจำ
          </ButtonLink>
        }
      />
    );
  }
  return <ErrorState description="ไม่สามารถดึงรายการประจำได้ กรุณาลองใหม่อีกครั้ง" onRetry={onRetry} />;
}
