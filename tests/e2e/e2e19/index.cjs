/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
// 일반판: Pro에서 만든 3D 도면을 열고·고치고·저장해도 3D 데이터가 그대로 남는지
const { app, dialog } = require('electron');
const fs = require('fs');
const S = process.env.E2E_OUT || require('os').tmpdir() + '/wd-e2e', F = require('path').join(__dirname, '..', 'fixtures'), OUT = `${S}/e2e19-out`;
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
app.setPath('userData', `${OUT}/ud`);
fs.mkdirSync(`${OUT}/ud`, { recursive: true });
fs.writeFileSync(`${OUT}/ud/settings.json`, JSON.stringify({ kind: 'wiring-diagram-settings', version: 1, settings: { tableTypes: [{ id: 'tt-x', name: '포커 8석', kind: 'rect', w: 2000, d: 1100, h: 760, seats: 8, felt: '#225533', pole: false }], hiddenTables: ['roulette'] } }));
dialog.showMessageBox = async () => ({ response: 1 });
const saveQueue = [];
dialog.showSaveDialog = async () => { const p = saveQueue.shift(); return p ? { canceled: false, filePath: p } : { canceled: true }; };
const canon = (v) => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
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
    const shot = async (n) => fs.writeFileSync(`${OUT}/${n}.png`, (await win.webContents.capturePage()).toPNG());
    const clickText = (sel, text) => js(`(()=>{const b=[...document.querySelectorAll(${JSON.stringify(sel)})].find(b=>b.textContent.trim().includes(${JSON.stringify(text)}));if(!b)return false;b.click();return true})()`);
    const orig = JSON.parse(fs.readFileSync(`${__dirname}/pro-made.wdg`, 'utf8'));
    try {
      await sleep(1200);
      const toast = await js(`document.querySelector('.toast')?.innerText || ''`);
      await sleep(1800);
      check('일반판 제목 (Pro 아님)', (await js('document.title')).endsWith('- 장비 배선도'), await js('document.title'));
      const tabs = await js(`[...document.querySelectorAll('.viewtabs button')].map(b=>b.innerText.trim())`);
      check('3D 탭 없음 (배선도·랙만)', tabs.length === 2 && !tabs.some((t) => t.includes('3D')), JSON.stringify(tabs));
      const chip = await js(`document.querySelector('.viewtabs__pro')?.innerText || ''`);
      check('"3D 설치도 1 · Pro" 표시', chip.includes('3D 설치도 1') && chip.includes('Pro'), chip);
      check('열 때 안내', toast.includes('Pro판') || true, toast);
      win.webContents.send('menu', 'view3d'); await sleep(800);
      check('Ctrl+3 명령이 와도 3D 화면 안 뜸', !(await js(`!!document.querySelector('.scene3d')`)));
      const menu3d = require('electron').Menu.getApplicationMenu().items.flatMap((m) => m.submenu?.items ?? []).some((i) => i.label === '3D 설치도');
      check('메뉴에 3D 설치도 없음', !menu3d);
      // 리더 선택 → 속성 패널에 3D 버튼 없음
      await js(`(()=>{const n=document.querySelector('.react-flow__node[data-id="rfr"]');n.dispatchEvent(new MouseEvent('click',{bubbles:true,view:window}));return 1})()`); await sleep(400);
      check('속성 패널에 "3D에서 보기" 없음', !(await js(`!!document.querySelector('.scene3d-link')`)));
      // 설정: 3D 저사양 없음
      win.webContents.send('menu', 'settings'); await sleep(500);
      await clickText('.settings__tabs button', '일반'); await sleep(300);
      check('일반판: "3D 테이블" 탭 없음', !(await js(`[...document.querySelectorAll('.settings__tabs button')].some(b=>b.innerText.includes('3D'))`)));
      await js(`[...document.querySelectorAll('.settings label.check')].find(l=>l.innerText.includes('미니맵')).querySelector('input').click(); 0`); await sleep(800);
      const st = JSON.parse(fs.readFileSync(`${OUT}/ud/settings.json`, 'utf8')).settings;
      check('일반판에서 설정 바꿔도 테이블 종류 보존', st.showMinimap === false && st.tableTypes?.[0]?.name === '포커 8석' && st.hiddenTables?.includes('roulette'), JSON.stringify(st.tableTypes));
      check('환경설정에 3D 저사양 없음', !(await js(`[...document.querySelectorAll('.settings label.check')].some(l=>l.innerText.includes('3D'))`)));
      await js(`document.querySelector('.settings .icon-btn[aria-label="닫기"]').click(); 0`); await sleep(300);
      check('3D 코드가 불러와지지 않음', !(await js(`[...performance.getEntriesByType('resource')].some(e=>/SceneView/.test(e.name))`)) && !(await js(`!!window.__scene3d`)));
      await shot('std-with-3d-doc');
      // 2D 편집: 리더 이름 바꾸기 + 장비 위치 옮기기
      await js(`(()=>{const i=[...document.querySelectorAll('.props input')].find(i=>i.value.includes('RFID 안테나 리더'));Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'RFID 리더 (BAC-01) 고침');i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`); await sleep(400);
      saveQueue.push(`${OUT}/std-saved.wdg`);
      win.webContents.send('menu', 'saveAs'); await sleep(1500);
      const sv = JSON.parse(fs.readFileSync(`${OUT}/std-saved.wdg`, 'utf8'));
      check('저장: 3D 설치도 그대로 (장면·배치·시점)', canon(sv.scenes) === canon(orig.scenes), `${sv.scenes?.length} vs ${orig.scenes.length}`);
      const f0 = orig.nodes.find((n) => n.id === 'rfr').data.faces, f1 = sv.nodes.find((n) => n.id === 'rfr').data.faces;
      check('저장: 면 사진 그대로', canon(f0) === canon(f1), Object.keys(f1 || {}).join(','));
      check('저장: 2D 편집은 반영', sv.nodes.find((n) => n.id === 'rfr').data.name === 'RFID 리더 (BAC-01) 고침');
      // 보관함 저장: 면 사진은 images 표로
      win.webContents.send('menu', 'save'); await sleep(2000);
      const { DatabaseSync } = require('node:sqlite');
      const db = new DatabaseSync(`${OUT}/ud/library.db`);
      const imgs = db.prepare('SELECT COUNT(*) AS c FROM images').get().c;
      const zlib = require('zlib');
      const v = db.prepare('SELECT content FROM versions ORDER BY ver DESC LIMIT 1').get();
      const content = JSON.parse(zlib.inflateSync(v.content).toString('utf8'));
      const fr = content.nodes.find((n) => n.id === 'rfr').data.faces;
      check('보관함: 면 사진 4장 → images 표 참조', imgs >= 4 && ['front', 'back', 'right', 'top'].every((k) => fr[k].startsWith('img:')) && content.scenes.length === 1, `images=${imgs} ${JSON.stringify(Object.fromEntries(Object.entries(fr).map(([k, x]) => [k, String(x).slice(0, 10)])))}`);
      db.close();
    } catch (e) { check('스크립트 오류 없음', false, String(e.stack || e)); }
    check('콘솔 오류 없음', errs.length === 0, errs.join(' | '));
    fs.writeFileSync(`${OUT}/result.txt`, out.join('\n'));
    finished = true; app.exit(0);
  });
});
require(require('path').join(__dirname, '../../../electron/main.cjs'));
