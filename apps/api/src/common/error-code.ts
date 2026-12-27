import { Prisma } from '../generated/prisma/client';

/** ใช้แทน error.message ใน log เพราะข้อความของ Prisma อาจมีชื่อรายการและยอดเงิน */
export function errorCode(error: unknown): string {
  if (error instanceof Prisma.PrismaClientKnownRequestError) return error.code;
  return error instanceof Error ? error.name : 'unknown';
}
