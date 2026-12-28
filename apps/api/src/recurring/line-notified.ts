import type { LineNotificationType, Prisma } from '../generated/prisma/client';

type NotifiedRound = { occurrenceId: string; type: LineNotificationType };

/**
 * จดว่ารอบนี้ส่ง LINE แล้วหรือไม่ต้องส่ง งาน 09:00 จะไม่ส่งอีก (spec ข้อ 5)
 * แถวอาจมีอยู่แล้วจากตอนผูก LINE จึงข้ามแถวซ้ำ ใช้ create ตรงๆ จะชน unique แล้วผู้ใช้จ่ายบิลไม่ได้
 */
export async function markNotified(
  tx: Prisma.TransactionClient,
  rounds: NotifiedRound[],
): Promise<void> {
  const sentAt = new Date();
  await tx.lineNotification.createMany({
    data: rounds.map(({ occurrenceId, type }) => ({ occurrenceId, type, sentAt })),
    skipDuplicates: true,
  });
}
