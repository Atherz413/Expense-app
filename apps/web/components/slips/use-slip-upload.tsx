'use client';

import { RECEIPT_IMAGE_TYPES, RECEIPT_MAX_BYTES } from '@expense/shared';
import { Camera } from 'lucide-react';
import { type ChangeEvent, useRef, useState } from 'react';
import { v7 as uuidv7 } from 'uuid';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { showErrorToast, showSuccessToast } from '@/components/ui/toast';
import { statusOf, toSubmitFailure } from '@/lib/api/errors';
import { type ReceiptUpload, useUploadReceipt } from '@/lib/api/receipts';

const UPLOADING = 'กำลังอัปโหลด...';

/** เน็ตหลุด, timeout, 500: สลิปอาจบันทึกไปแล้ว / 503 = api บอกชัดว่าไม่ได้บันทึก (spec ข้อ 11.1) */
function mayHaveBeenSaved(error: unknown): boolean {
  const status = statusOf(error);
  return status === undefined || (status >= 500 && status !== 503);
}

/** ข้อความใน dialog "ลองใหม่" / null = คำตอบชัดเจนแล้วว่าไม่ได้บันทึก ให้แสดงเป็น toast */
function retryMessage(error: unknown): string | null {
  // คำขอก่อนหน้ายังไม่จบ อาจเป็นใบเดียวกัน จึงต้องเก็บ id เดิมไว้ ไม่งั้นได้สลิปซ้ำ
  if (statusOf(error) === 409) return toSubmitFailure(error).message;
  if (mayHaveBeenSaved(error)) return 'เช็คอินเทอร์เน็ตแล้วลองใหม่ รูปเดิมจะไม่ถูกบันทึกซ้ำ';
  return null;
}

/**
 * เลือกรูปแล้วอัปโหลดทันที
 * scanButton วางได้ตามแบบของแต่ละ state / uploadParts ต้องอยู่ในหน้าตลอด ไม่งั้นรูปที่รอลองใหม่หาย
 */
export function useSlipUpload(onUploaded: () => void) {
  const upload = useUploadReceipt();
  const fileInput = useRef<HTMLInputElement>(null);
  const [retry, setRetry] = useState<{ slip: ReceiptUpload; message: string } | null>(null);

  async function send(slip: ReceiptUpload) {
    try {
      await upload.mutateAsync(slip);
    } catch (error) {
      const message = retryMessage(error);
      if (message) return setRetry({ slip, message });
      setRetry(null);
      return showErrorToast(toSubmitFailure(error).message);
    }
    setRetry(null);
    showSuccessToast('อัปโหลดสลิปแล้ว');
    onUploaded();
  }

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // ล้างไว้ ไม่งั้นเลือกรูปเดิมอีกครั้งแล้วไม่เกิดอะไรขึ้น
    event.target.value = '';
    if (!file || upload.isPending) return;
    if (file.size > RECEIPT_MAX_BYTES) return showErrorToast('ไฟล์ใหญ่เกิน 5 MB');
    // id ใหม่ต่อการเลือกรูป 1 ครั้ง "ลองใหม่" ใช้ id เดิม จึงไม่ได้สลิปซ้ำ (spec ข้อ 11)
    void send({ id: uuidv7(), file });
  }

  const scanButton = (
    <Button
      className="w-full"
      loading={upload.isPending}
      loadingText={UPLOADING}
      onClick={() => fileInput.current?.click()}
    >
      <Camera aria-hidden className="size-4 shrink-0" strokeWidth={2.2} />
      สแกนสลิป
    </Button>
  );

  const uploadParts = (
    <>
      {/* ไม่ใส่ image/heic iPhone จะแปลงเป็น JPEG ให้ / ไม่ใส่ capture จะได้เลือกทั้งกล้องและคลังรูป */}
      <input
        ref={fileInput}
        type="file"
        accept={RECEIPT_IMAGE_TYPES.join(',')}
        aria-label="เลือกรูปสลิป"
        className="hidden"
        onChange={chooseFile}
      />
      {retry && (
        <Dialog open onClose={() => setRetry(null)} title="อัปโหลดไม่สำเร็จ" locked={upload.isPending}>
          <p className="mt-2 text-sm text-pretty text-ink-secondary">{retry.message}</p>
          <DialogActions>
            <Button variant="secondary" disabled={upload.isPending} onClick={() => setRetry(null)}>
              ยกเลิก
            </Button>
            <Button
              loading={upload.isPending}
              loadingText={UPLOADING}
              onClick={() => void send(retry.slip)}
            >
              ลองใหม่
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </>
  );

  return { scanButton, uploadParts };
}
