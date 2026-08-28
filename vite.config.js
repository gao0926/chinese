import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // 字表/读音数据里大量中文字面量，默认会转义成 \uXXXX，体积翻倍；模块脚本一律按 UTF-8 解码，保留原文即可
  esbuild: { charset: 'utf8' },
});
