import { useEffect, useRef } from 'react';

/** กด ✕ ออกไประหว่างบันทึก แล้วต้องไม่ถูกพาไปหน้าอื่นตอนบันทึกเสร็จ */
export function useIsOpen() {
  const isOpen = useRef(false);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);
  return isOpen;
}
