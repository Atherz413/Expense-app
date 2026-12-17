/**
 * Next ส่ง IP จริงของผู้ใช้ให้ api พร้อม secret ที่รู้กันแค่สองฝั่ง (spec ข้อ 11 Rate limit)
 * ห้ามบันทึกค่าของ header ทั้งสองลง log
 */
export const INTERNAL_SECRET_HEADER = 'x-internal-secret';
export const CLIENT_IP_HEADER = 'x-client-ip';
