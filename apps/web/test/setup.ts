import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// jsdom ไม่มี API เหล่านี้ แต่ Radix เรียกใช้ (test ที่รันใน node ไม่มี Element)
if (typeof Element !== 'undefined') {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => undefined;
  Element.prototype.releasePointerCapture = () => undefined;
  Element.prototype.scrollIntoView = () => undefined;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  afterEach(cleanup);
}
