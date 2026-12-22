import { TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconBox } from './icon-box';

type ErrorStateProps = {
  /** เช่น "ไม่สามารถดึงรายการได้ กรุณาลองใหม่อีกครั้ง" */
  description: string;
  onRetry: () => void;
};

/** โหลดส่วนนี้ไม่สำเร็จ: การ์ด p 24 ระยะ 12 กล่องไอคอน 48 หัวข้อ 18 (design-system 5.4 #2, 8.1 #13) */
export function ErrorState({ description, onRetry }: ErrorStateProps) {
  return (
    <Card role="alert" className="flex flex-col items-center gap-3 p-6 text-center">
      <IconBox icon={TriangleAlert} tone="alert" />
      <div className="flex max-w-xs flex-col gap-1">
        <h2 className="font-heading text-headline font-semibold text-balance">โหลดข้อมูลไม่สำเร็จ</h2>
        <p className="text-sm text-pretty text-ink-secondary">{description}</p>
      </div>
      <Button variant="secondary" onClick={onRetry}>
        ลองใหม่
      </Button>
    </Card>
  );
}
