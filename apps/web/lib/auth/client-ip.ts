/**
 * proxy แต่ละตัวต่อ IP ที่มันเห็นไว้ท้าย X-Forwarded-For ส่วนค่าด้านซ้ายผู้ใช้เขียนเองได้
 * จึงนับจากขวาตามจำนวน proxy ที่เชื่อถือ และไม่อ่านเลยถ้าไม่มี proxy
 */
export function getForwardedClientIp(headers: Headers, trustedHops: number): string | null {
  if (trustedHops === 0) return null;
  const addresses = headers.get('x-forwarded-for')?.split(',') ?? [];
  return addresses.at(-trustedHops)?.trim() || null;
}
