import { Prisma } from '../generated/prisma/client';

/** ชน unique index ของตารางนี้ เช่น สร้างชื่อเดียวกันพร้อมกัน */
export const isUniqueViolation = (error: unknown, modelName: Prisma.ModelName) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002' &&
  error.meta?.modelName === modelName;
