import { fieldError } from '../common/field-error';
import type { Prisma } from '../generated/prisma/client';

type ChannelUse = { userId: string; paymentChannelId: string | null };

/**
 * ช่องทางที่รายการอ้างถึง null = ไม่ระบุ / ไม่มีจริง ถูกลบ และของคนอื่น ต้องได้ข้อความเดียวกัน (spec ข้อ 11)
 * ต้องเรียกหลัง lockUser ไม่งั้นช่องทางอาจถูกลบหลังตรวจเสร็จ
 */
export async function assertChannelUsable(
  tx: Prisma.TransactionClient,
  { userId, paymentChannelId }: ChannelUse,
): Promise<void> {
  if (paymentChannelId === null) return;
  const channel = await tx.paymentChannel.findFirst({
    where: { id: paymentChannelId, userId, deletedAt: null },
    select: { id: true },
  });
  if (!channel) throw fieldError(400, 'paymentChannelId', 'ไม่พบช่องทางนี้ กรุณาเลือกใหม่');
}
