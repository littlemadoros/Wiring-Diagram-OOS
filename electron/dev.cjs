/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
// 개발 모드: Vite 개발 서버를 띄운 뒤 Electron을 실행 (코드 수정 시 즉시 반영)
const { spawn } = require('node:child_process');

(async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ mode: 'development', server: { port: 5173, strictPort: false } });
  await server.listen();
  const url = server.resolvedUrls.local[0];
  console.log(`[dev] Vite: ${url}`);

  const electron = require('electron'); // electron 실행 파일 경로
  const child = spawn(electron, ['.'], {
    stdio: 'inherit',
    env: { ...process.env, VITE_DEV_SERVER_URL: url },
  });
  child.on('exit', async (code) => {
    await server.close();
    process.exit(code ?? 0);
  });
})();
