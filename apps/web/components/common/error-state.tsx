import { TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

type ErrorStateProps = {
  /** เช่น "ไม่สามารถดึงรายการได้ กรุณาลองใหม่อีกครั้ง" */
  description: string;
  onRetry: () => void;
};

/** โหลดส่วนนี้ไม่สำเร็จ (design-system ข้อ 5.4 #2) */
export function ErrorState({ description, onRetry }: ErrorStateProps) {
  return (
    <Card role="alert" className="flex flex-col items-center gap-3 py-6 text-center">
      <TriangleAlert aria-hidden className="size-8 text-destructive" />
      <div>
        <h2 className="font-heading text-xl font-semibold">โหลดข้อมูลไม่สำเร็จ</h2>
        <p className="text-sm text-ink-secondary">{description}</p>
      </div>
      <Button variant="secondary" onClick={onRetry}>
        ลองใหม่
      </Button>
    </Card>
  );
}
