import { act, fireEvent } from '@testing-library/react';
import { type ReactNode, Suspense, use, useState } from 'react';
import { vi } from 'vitest';

type Page = { href: string; loaded: Promise<void> };

/** promise ที่ React รู้ว่าเสร็จแล้ว use() จึงไม่รอ */
function loadedPage(href: string): Page {
  const loaded = Object.assign(Promise.resolve(), { status: 'fulfilled', value: undefined });
  return { href, loaded };
}

/**
 * จำลอง router.replace ของ Next: URL เปลี่ยนใน transition ที่ค้างอยู่จนโหลดหน้าใหม่เสร็จ (lagMs)
 * ระหว่างนั้นหน้าเดิมยังแสดงอยู่ และ useOptimistic ยังถือค่าที่เพิ่งเลือก / replace ครั้งหลังทับครั้งก่อน
 * ใช้กับ vi.useFakeTimers แล้วเดินเวลาด้วย advanceTimersByTimeAsync ใน act
 */
export function createLaggingRouter(initialHref: string, lagMs: number) {
  let setPage: (page: Page) => void = () => undefined;
  let href = initialHref;

  const replace = vi.fn((next: string) => {
    setPage({ href: next, loaded: new Promise((resolve) => setTimeout(resolve, lagMs)) });
  });

  function Loaded({ page, children }: { page: Page; children: (url: URL) => ReactNode }) {
    use(page.loaded);
    href = page.href;
    return children(new URL(page.href, 'http://localhost'));
  }

  /** หน้าที่อ่านตัวกรองจาก URL ปัจจุบัน */
  function Host({ children }: { children: (url: URL) => ReactNode }) {
    const [page, set] = useState(() => loadedPage(initialHref));
    setPage = set;
    return (
      <Suspense fallback={null}>
        <Loaded page={page}>{children}</Loaded>
      </Suspense>
    );
  }

  return {
    replace,
    Host,
    /** URL ที่หน้าแสดงอยู่ */
    url: () => decodeURIComponent(href),
    /** URL เปลี่ยนจากนอกหน้า เช่น ย้อนกลับ / ไปข้างหน้า */
    navigate: (next: string) => act(() => setPage(loadedPage(next))),
  };
}

/** เดินเวลาปลอม แล้วรอ React ทำงานที่ค้างให้เสร็จ */
export const tick = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

/**
 * fireEvent ใน act แบบ async: ใน act แบบ sync React ไม่ลอง render หน้าที่รอโหลดใหม่หลังโหลดเสร็จ
 * (ไม่ใช่พฤติกรรมของแอปจริง เป็นข้อจำกัดของ act)
 */
const inAsyncAct = (run: () => void) =>
  act(() => {
    run();
    return Promise.resolve();
  });
export const typeInto = (input: HTMLElement, text: string) =>
  inAsyncAct(() => fireEvent.change(input, { target: { value: text } }));
export const clickOn = (element: HTMLElement) => inAsyncAct(() => fireEvent.click(element));
