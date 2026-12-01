/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
const { app, dialog, shell, clipboard } = require('electron');
const fs = require('fs');
const S = process.env.E2E_OUT || require('os').tmpdir() + '/wd-e2e', F = require('path').join(__dirname, '..', 'fixtures'), OUT = `${S}/e2e10-out`;
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
app.setPath('userData', `${OUT}/ud`);
const opened = [];
shell.openExternal = async (u) => { opened.push(u); };
let boxResponse = 1; const boxes = [];
dialog.showMessageBox = async (_w, o) => { boxes.push(o); return { response: boxResponse }; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = []; const errs = [];
const check = (n, ok, d = '') => out.push(`${ok ? 'PASS' : 'FAIL'} ${n}${d ? ' — ' + String(d).replace(/\n/g, ' ') : ''}`);
let started = false, finished = false;
app.on('before-quit', (e) => { if (!finished) e.preventDefault(); });
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  win.setSize(1800, 1100);
  win.webContents.on('console-message', (_ev, level, msg) => { if (level >= 2 && !/ResizeObserver|Security|DevTools/.test(msg)) errs.push(msg.slice(0, 200)); });
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c);
    try {
      await sleep(3000);
      const credit = await js(`document.querySelector('.credit')?.innerText.replace(/\\s+/g,' ')`);
      check('오른쪽 창 아래에 문의 메일 표시', credit?.includes('문의 littlemadoros@makerjeju.com'), credit);
      const img = await js(`(()=>{const i=document.querySelector('.credit__logo img');return i?{w:i.naturalWidth,h:i.getBoundingClientRect().height,alt:i.alt}:null})()`);
      check('제작 정보에 회사 로고', img?.w === 600 && img.h > 30 && img.alt === 'TheFineSoft', JSON.stringify(img));
      fs.writeFileSync(`${OUT}/credit.png`, (await win.webContents.capturePage()).toPNG());
      win.webContents.debugger.attach(); await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] }); await sleep(500);
      const cur = await js(`document.querySelector('.credit__logo img').currentSrc`);
      check('어두운 화면에서는 밝은 글자 로고', /logo-dark/.test(cur), cur.slice(-40));
      fs.writeFileSync(`${OUT}/credit-dark.png`, (await win.webContents.capturePage()).toPNG());
      await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [] }); win.webContents.debugger.detach(); await sleep(300);
      const urlBefore = await js('location.href');
      await js(`document.querySelector('.credit a').click(); 0`); await sleep(800);
      check('메일 주소 클릭 → 메일 프로그램(mailto) 열기, 화면은 그대로', opened.some((u) => u === 'mailto:littlemadoros@makerjeju.com') && (await js('location.href')) === urlBefore, JSON.stringify(opened));
      const title = await js(`document.querySelector('.brand__mark')?.title`);
      check('로고 풍선 도움말에 문의 메일', title?.includes('littlemadoros@makerjeju.com'), title);
      // 도움말 → 정보
      const { Menu } = require('electron');
      const find = (items, label) => { for (const i of items) { if (i.label === label) return i; if (i.submenu) { const r = find(i.submenu.items, label); if (r) return r; } } };
      const info = find(Menu.getApplicationMenu().items, '정보');
      boxResponse = 1; opened.length = 0;
      info.click(); await sleep(500);
      check('정보 창에 로고 + 문의 메일 + 메일 쓰기 버튼', boxes.at(-1)?.icon && !boxes.at(-1).icon.isEmpty() && boxes.at(-1)?.detail.includes('문의: littlemadoros@makerjeju.com') && boxes.at(-1).buttons.includes('문의 메일 쓰기') && opened[0]?.startsWith('mailto:littlemadoros@makerjeju.com?subject='), opened[0]);
      boxResponse = 2; clipboard.writeText('');
      info.click(); await sleep(500);
      { const t = await clipboard.readText(); check('정보 창 "메일 주소 복사"', t === 'littlemadoros@makerjeju.com', t); }
    } catch (e) { check('스크립트 오류 없음', false, String(e.stack || e)); }
    check('콘솔 오류 없음', errs.length === 0, errs.join(' | '));
    fs.writeFileSync(`${OUT}/result.txt`, out.join('\n'));
    finished = true; app.exit(0);
  });
});
require(require('path').join(__dirname, '../../../electron/main.cjs'));
