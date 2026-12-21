/** ปิด connection แล้วล็อกของ DB test หลุดไปด้วย ชุดที่รออยู่จึงเริ่มได้ */
export default async function globalTeardown() {
  await globalThis.testLock?.end();
}
