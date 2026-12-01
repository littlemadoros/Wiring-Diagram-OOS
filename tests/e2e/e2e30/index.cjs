/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
// v1.29 DXF(AutoCAD) 내보내기: 도구 막대·메뉴, 레이어, 한글, 케이블·장비·주석, 사진 안내
const { app, dialog, ipcMain } = require('electron');
const fs = require('fs');
const S = process.env.E2E_OUT || require('os').tmpdir() + '/wd-e2e', OUT = `${S}/e2e30-out`;
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
app.setPath('userData', `${OUT}/ud`);
dialog.showMessageBox = async () => ({ response: 1 });
const saved = [];
const handle = ipcMain.handle.bind(ipcMain);
ipcMain.handle = (ch, fn) => handle(ch, ch === 'save-export' ? async (_e, name, data, enc, filters) => { saved.push({ name, data, enc, filters }); const p = `${OUT}/${name}`; fs.writeFileSync(p, data, enc === 'base64' ? 'base64' : 'utf8'); return p; } : fn);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = []; const errs = [];
const check = (n, ok, d = '') => out.push(`${ok ? 'PASS' : 'FAIL'} ${n}${d ? ' — ' + String(d).replace(/\n/g, ' ').slice(0, 300) : ''}`);
let started = false, finished = false;
app.on('before-quit', (e) => { if (!finished) e.preventDefault(); });
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  win.setSize(1800, 1100);
  win.webContents.on('console-message', (_ev, level, msg) => { if (level >= 2 && !/ResizeObserver|Security|DevTools/.test(msg)) errs.push(msg.slice(0, 200)); });
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c);
    const toast = () => js(`document.querySelector('.toast')?.innerText ?? ''`);
    const pairs = (t) => { const l = t.split(/\r\n/); const p = []; for (let i = 0; i + 1 < l.length; i += 2) p.push([+l[i], l[i + 1]]); return p; };
    try {
      await sleep(3500);
      // 1) 도구 막대 DXF 버튼 (샘플 1페이지: 장비실)
      check('도구 막대에 DXF 버튼', await js(`[...document.querySelectorAll('header button')].some(b=>b.innerText.trim()==='DXF')`));
      await js(`[...document.querySelectorAll('header button')].find(b=>b.innerText.trim()==='DXF').click(); 0`); await sleep(2000);
      const d1 = saved.find((s) => s.name.endsWith('.dxf'));
      check('DXF 저장 (이름·확장자·필터)', !!d1 && d1.filters?.[0]?.extensions?.[0] === 'dxf', d1 ? d1.name : 'none');
      check('저장 알림', /DXF를 저장했습니다/.test(await toast()), await toast());
      const p = pairs(d1.data);
      const count = (v) => p.filter(([c, x]) => c === 0 && x === v).length;
      check('R12 구조 (AC1009, EOF)', d1.data.includes('AC1009') && p.at(-1)?.[1] === 'EOF');
      const layers = p.filter(([c], i) => c === 2 && p[i - 1]?.[1] === 'LAYER').map(([, v]) => v);
      check('레이어: 장비·장비 글자·케이블·케이블 번호', ['WD_DEVICE', 'WD_DEVICE_TEXT', 'WD_CABLE', 'WD_CABLE_LABEL'].every((l) => layers.includes(l)), layers.join(','));
      const nodes = await js(`document.querySelectorAll('.react-flow__node-device').length`);
      const edges = await js(`document.querySelectorAll('.react-flow__edge').length`);
      check('장비 상자·케이블 선 수가 화면만큼', count('POLYLINE') + count('LINE') >= nodes * 2 + edges, `poly ${count('POLYLINE')} line ${count('LINE')} / 장비 ${nodes} 케이블 ${edges}`);
      const texts = p.filter(([c], i) => c === 1 && i > 0).map(([, v]) => v);
      check('글자: 한글은 \\U+ 표기, 케이블 번호 C-001', texts.some((t) => t.includes('\\U+')) && texts.some((t) => /^C-001/.test(t)), texts.slice(0, 4).join(' | '));
      check('케이블은 신호 색 (HDMI 파랑 = ACI 5 근처, 7 아님)', p.some(([c, v], i) => c === 8 && v === 'WD_CABLE' && p[i + 1]?.[0] === 62 && p[i + 1][1] !== '7'));
      check('점선 케이블 (LAN 등) → DASHED', p.some(([c, v]) => c === 6 && v === 'DASHED'));
      fs.writeFileSync(`${OUT}/page1.dxf`, d1.data);
      // 2) 메뉴로 2페이지 (메인홀 비디오월)
      await js(`[...document.querySelectorAll('.page-tabs button, .pagetabs button, [class*=page] button')].find(b=>b.innerText.includes('비디오월'))?.click(); 0`); await sleep(1200);
      saved.length = 0;
      win.webContents.send('menu', 'exportDxf'); await sleep(2000);
      const d2 = saved.find((s) => s.name.endsWith('.dxf'));
      check('메뉴 → DXF (다른 페이지)', !!d2 && d2.data !== d1.data, d2?.name);
      if (d2) fs.writeFileSync(`${OUT}/page2.dxf`, d2.data);
      // 3) 주석 도형 (화살표·안전 기호) → WD_NOTE
      await js(`[...document.querySelectorAll('header button')].find(b=>b.innerText.includes('주석')).click(); 0`); await sleep(300);
      const items = await js(`[...document.querySelectorAll('.menu-pop button, .dropdown button, [role=menu] button, .note-menu button')].map(b=>b.innerText.trim()).filter(Boolean).slice(0,20)`);
      const pick = items.find((t) => /화살표/.test(t)) ?? items.find((t) => /도형|사각/.test(t));
      if (pick) { await js(`[...document.querySelectorAll('.menu-pop button, .dropdown button, [role=menu] button, .note-menu button')].find(b=>b.innerText.trim()===${JSON.stringify(pick)}).click(); 0`); await sleep(600); }
      saved.length = 0;
      win.webContents.send('menu', 'exportDxf'); await sleep(2000);
      const d3 = saved.find((s) => s.name.endsWith('.dxf'));
      check('주석 도형 → WD_NOTE 레이어', !!d3 && /\r\n  8\r\nWD_NOTE\r\n/.test(d3.data), pick ? `주석: ${pick}` : `메뉴 항목: ${items.join(',')}`);
      if (d3) fs.writeFileSync(`${OUT}/page2-note.dxf`, d3.data);
    } catch (e) { check('스크립트 오류 없음', false, String(e.stack || e)); }
    check('콘솔 오류 없음', errs.length === 0, errs.join(' | '));
    fs.writeFileSync(`${OUT}/result.txt`, out.join('\n'));
    finished = true; app.exit(0);
  });
});
require(require('path').join(__dirname, '../../../electron/main.cjs'));
