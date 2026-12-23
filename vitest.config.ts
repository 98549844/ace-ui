import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * 前端单测：只跑 tests/ 下与业务无关的纯逻辑（格式化、路径折叠等）。
 * 组件级测试不在范围内——页面渲染靠浏览器手测更准。
 */
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    include: ['tests/**/*.spec.ts'],
    environment: 'node',
  },
});
