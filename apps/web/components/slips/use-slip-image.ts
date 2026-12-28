import { useState } from 'react';
import { useReceiptImageUrl } from '@/lib/api/receipts';

export type SlipImage = {
  /** null = ยังโหลดลิงก์อยู่หรือเปิดรูปไม่ได้ */
  url: string | null;
  isBroken: boolean;
  onBroken: () => void;
  onRetry: () => void;
};

/** เรียกที่เดียวต่อหน้า ทุกที่ในหน้าจึงใช้ลิงก์เดียวกันและเบราว์เซอร์ไม่ต้องโหลดรูปเดิมซ้ำ */
export function useSlipImage(id: string): SlipImage {
  const image = useReceiptImageUrl(id);
  /** ลิงก์ที่เปิดรูปไม่ได้ เช่น หมดอายุแล้ว */
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const url = image.data?.url ?? null;
  const cannotOpen = image.isError || (url !== null && url === brokenUrl);
  return {
    url: cannotOpen ? null : url,
    isBroken: cannotOpen && !image.isFetching,
    onBroken: () => setBrokenUrl(url),
    onRetry: () => {
      setBrokenUrl(null);
      void image.refetch();
    },
  };
}
