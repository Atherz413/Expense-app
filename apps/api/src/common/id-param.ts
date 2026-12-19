import { idSchema } from '@expense/shared';

/** id ใน path ที่ไม่ใช่ UUID ต้องได้ 400 ไม่งั้น Postgres จะ error เป็น 500 */
export const idParamSchema = idSchema('id ไม่ถูกต้อง');
