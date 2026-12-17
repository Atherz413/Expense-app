import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'auth:isPublic';

/** endpoint ที่ไม่ต้อง login ถ้าไม่ใส่ ทุก endpoint ต้องมี access token */
export const Public = () => SetMetadata(IS_PUBLIC, true);
