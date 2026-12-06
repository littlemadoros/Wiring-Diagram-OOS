/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import pkg from './package.json' with { type: 'json' };
import { manualPlugin } from './tools/manual.mjs';

// `npm run build:single` → dist/index.html 한 파일 (폐쇄망 배포/미리보기용)
export default defineConfig(({ mode }) => ({
  base: './', // Electron에서 file:// 로 열기 위해 상대 경로
  // 사용 설명서(docs/manual → dist/manual). 한 파일 빌드(미리보기)에는 넣지 않음
  plugins: [react(), ...(mode === 'single' ? [viteSingleFile()] : [manualPlugin({ root: import.meta.dirname, edition: 'standard', version: pkg.version })])],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
}));
