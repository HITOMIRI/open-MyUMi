import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
});

if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent() {
        return false;
      },
    }) as MediaQueryList;
}

if (!globalThis.ResizeObserver) {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

// jsdom 没有实现带伪元素参数的 getComputedStyle; antd Table 在挂载时会用它
// 测量滚动条宽度, 触发 "Not implemented" 并让 vitest 以非零码退出.
// 测试环境忽略伪元素参数即可.
const jsdomGetComputedStyle = window.getComputedStyle.bind(window);
window.getComputedStyle = ((element: Element) => jsdomGetComputedStyle(element)) as typeof window.getComputedStyle;
