'use client';

import { useRouter } from 'next/navigation';
import { startTransition, useCallback, useOptimistic } from 'react';

/**
 * ตัวกรองที่อยู่ใน URL ซึ่งเปลี่ยนตามหลัง router.replace ชั่วขณะ (ระหว่างรอโหลดหน้า)
 * target = ค่าล่าสุดที่ผู้ใช้เลือก ใช้แสดงช่องค้นหา / ตัวกรอง และสร้างค่าถัดไป
 * ไม่งั้นเปลี่ยน 2 อย่างติดกันก่อน URL เปลี่ยน อย่างหลังจะสร้างจาก URL เก่าแล้วทับอย่างแรก
 * การดึงข้อมูลและรายการยังใช้ filter จาก URL / transition จบ (URL เปลี่ยนแล้ว) target กลับมาเท่ากับ URL
 */
export function useUrlFilter<T>(filter: T, hrefOf: (next: T) => string) {
  const router = useRouter();
  const [target, setTarget] = useOptimistic(filter);
  const go = useCallback(
    (next: T) =>
      startTransition(() => {
        setTarget(next);
        // replace ไม่ใช่ push: พิมพ์ค้นหาทีละตัวไม่ควรเพิ่มประวัติให้กดย้อนกลับทีละตัว
        router.replace(hrefOf(next), { scroll: false });
      }),
    [router, hrefOf, setTarget],
  );
  return [target, go] as const;
}
