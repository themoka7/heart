import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// 두 진입 페이지: 한국어 '/' (index.html), 영어 '/en/' (en/index.html). 코드는 같고 i18n.ts 가 주소로 언어를 고른다.
export default defineConfig({
  build: {
    rollupOptions: {
      input: { main: resolve(import.meta.dirname, 'index.html'), en: resolve(import.meta.dirname, 'en/index.html') },
    },
  },
});
