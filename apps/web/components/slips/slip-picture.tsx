import { ErrorState } from '@/components/common/error-state';
import { Loading, Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import type { SlipImage } from './use-slip-image';

type SlipImgProps = { image: SlipImage; alt: string; className?: string };

/** พื้นเทาระหว่างที่ยังไม่มีรูป ขนาดกำหนดจากที่ใช้ */
export function SlipImg({ image, alt, className }: SlipImgProps) {
  const boxClass = cn('rounded-sm bg-muted object-contain', className);
  if (!image.url) return <div aria-hidden className={boxClass} />;
  return (
    // ไม่ใช้ next/image เพราะ server ของ Next จะเก็บสำเนารูปสลิป (spec ข้อ 9)
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={image.url}
      alt={alt}
      referrerPolicy="no-referrer"
      className={boxClass}
      onError={image.onBroken}
    />
  );
}

/** รูปเต็มความกว้าง พร้อม loading และลองใหม่ */
export function SlipPicture({ image }: { image: SlipImage }) {
  if (image.isBroken) {
    return <ErrorState description="ไม่สามารถเปิดรูปสลิปได้ กรุณาลองใหม่อีกครั้ง" onRetry={image.onRetry} />;
  }
  if (!image.url) {
    return (
      <Loading>
        <Skeleton className="h-96" />
      </Loading>
    );
  }
  return <SlipImg image={image} alt="รูปสลิป" className="min-h-48 w-full" />;
}
