/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
const { app, dialog } = require('electron');
const fs = require('fs');
const S = process.env.E2E_OUT || require('os').tmpdir() + '/wd-e2e', F = require('path').join(__dirname, '..', 'fixtures'), OUT = `${S}/e2e4-out`;
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
app.setPath('userData', `${OUT}/ud`);
const saveQueue = [];
dialog.showSaveDialog = async () => { const p = saveQueue.shift(); return p ? { canceled: false, filePath: p } : { canceled: true }; };
dialog.showMessageBox = async () => ({ response: 1 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = []; const errs = [];
const check = (n, ok, d = '') => out.push(`${ok ? 'PASS' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`);
let started = false, finished = false;
app.on('before-quit', (e) => { if (!finished) e.preventDefault(); });
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  win.setSize(1700, 1050);
  win.webContents.on('console-message', (_ev, level, msg) => { if (level >= 2 && !/ResizeObserver|Security|DevTools/.test(msg)) errs.push(msg.slice(0, 200)); });
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c);
    const menu = async (c, w = 700) => { win.webContents.send('menu', c); await sleep(w); };
    const key = async (keyCode, modifiers = []) => { win.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers }); win.webContents.sendInputEvent({ type: 'char', keyCode, modifiers }); win.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers }); await sleep(250); };
    const clickText = (sel, text) => js(`(()=>{const b=[...document.querySelectorAll(${JSON.stringify(sel)})].find(b=>b.textContent.includes(${JSON.stringify(text)}));if(!b)return false;b.click();return true})()`);
    const setVal = (sel, v) => js(`(()=>{const i=document.querySelector(${JSON.stringify(sel)});const proto=i.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(i,${JSON.stringify(v)});i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`);
    const title = () => js('document.title');
    const addDevice = async (q) => {
      const p = await js(`(()=>{const b=document.querySelector('.react-flow__pane').getBoundingClientRect();return {x:b.x+b.width/2+(Math.random()*300-150),y:b.y+b.height/2+(Math.random()*200-100)}})()`);
      const x = Math.round(p.x), y = Math.round(p.y);
      win.webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 }); win.webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
      win.webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 2 }); win.webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 2 });
      await sleep(300);
      for (const ch of q) { win.webContents.sendInputEvent({ type: 'char', keyCode: ch }); await sleep(20); }
      await sleep(200); await key('Enter'); await sleep(300);
    };
    try {
      await sleep(2500);
      await menu('new', 800);
      await addDevice('매트릭스');
      await menu('save', 1200);
      check('Ctrl+S → 보관함 v1', /\(v1\)/.test(await title()) && !(await title()).startsWith('●'), await title());
      check('보관함 DB 파일 생성', fs.existsSync(`${OUT}/ud/library.db`));
      await addDevice('프리뷰');
      check('변경 후 저장 안 됨 표시', (await title()).startsWith('●'));
      // 메모 남기고 버전 저장
      await menu('saveVersion', 800);
      check('버전 기록 창 열림', await js(`!!document.querySelector('.ver')`));
      await setVal('.ver__save textarea', '모니터 추가');
      await clickText('.ver__save button', '저장');
      await sleep(1200);
      const items = await js(`[...document.querySelectorAll('.ver__item')].map(e=>e.textContent)`);
      check('메모와 함께 v2 저장, 목록 2개', items.length === 2 && items[0].includes('v2') && items[0].includes('모니터 추가'), JSON.stringify(items));
      check('v1 자동 메모 = 처음 저장', items[1]?.includes('처음 저장'));
      // v1 선택 → 차이 표시 → 되돌리기
      await js(`[...document.querySelectorAll('.ver__item')][1].click(); 0`); await sleep(800);
      const diff = await js(`document.querySelector('.ver__detail').innerText`);
      check('v1 → 지금 화면 차이: 장비 + 프리뷰 모니터', diff.includes('+ 프리뷰 모니터'), diff.replace(/\n/g, ' | ').slice(0, 200));
      await clickText('.ver__actions button', '되돌리기'); await sleep(800);
      const n = await js(`document.querySelectorAll('.react-flow__node-device').length`);
      check('v1으로 되돌리기 → 장비 1대, 저장 안 됨', n === 1 && (await title()).startsWith('●'), `${n} ${await title()}`);
      await menu('save', 1200);
      await menu('versions', 1000);
      const items2 = await js(`[...document.querySelectorAll('.ver__item')].map(e=>e.textContent)`);
      check('되돌린 뒤 저장 → v3 "v1으로 되돌림"', items2[0]?.includes('v3') && items2[0].includes('v1으로 되돌림'), items2[0]);
      await key('Escape');
      // 같은 내용 다시 저장 → 새 버전 안 생김
      await menu('save', 1000);
      check('바뀐 것 없이 저장 → v3 그대로', /\(v3\)/.test(await title()), await title());

      // 파일로 내보내기 → docId 포함
      const f = `${OUT}/exp.wdg`; saveQueue.push(f);
      await menu('saveAs', 1500);
      const fileDoc = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
      check('.wdg 내보내기에 보관함 id 포함', !!fileDoc?.meta?.docId, fileDoc?.meta?.docId);

      // 두 번째 도면
      await menu('sample', 1500);
      await menu('save', 1200);
      await menu('library', 1000);
      const rows = await js(`[...document.querySelectorAll('.lib__table tbody tr')].map(r=>r.innerText.replace(/\\s+/g,' '))`);
      check('보관함 목록 2개', rows.length === 2, JSON.stringify(rows));
      // 첫 도면 열기
      await js(`[...document.querySelectorAll('.lib__table tbody tr')].find(r=>!r.classList.contains('is-current')).querySelector('.btn--primary').click(); 0`);
      await sleep(1500);
      const t2 = await title();
      check('보관함에서 다른 도면 열기', /\(v3\)/.test(t2) && (await js(`document.querySelectorAll('.react-flow__node-device').length`)) === 1, t2);

      // 휴지통 → 되살리기
      await menu('library', 1000);
      await js(`window.confirm=()=>true; [...document.querySelectorAll('.lib__table tbody tr')].find(r=>!r.classList.contains('is-current')).querySelector('.icon-btn').click(); 0`);
      await sleep(800);
      const afterDel = await js(`document.querySelectorAll('.lib__table tbody tr').length`);
      await clickText('.lib__foot button', '휴지통'); await sleep(500);
      await clickText('.lib__table button', '되살리기'); await sleep(800);
      await clickText('.lib__foot button', '도면 목록'); await sleep(500);
      const afterRestore = await js(`document.querySelectorAll('.lib__table tbody tr').length`);
      check('휴지통 이동·되살리기', afterDel === 1 && afterRestore === 2, `${afterDel} → ${afterRestore}`);
      // 백업
      const b = `${OUT}/backup.db`; saveQueue.push(b);
      await clickText('.lib__foot button', '백업'); await sleep(1500);
      check('보관함 백업 파일', fs.existsSync(b) && fs.statSync(b).size > 4096);
      await key('Escape');

      // 재시작 후에도 보관함 버전 유지 확인은 DB 직접 조회
      const { DatabaseSync } = require('node:sqlite');
      const db = new DatabaseSync(b);
      const vc = db.prepare('SELECT COUNT(*) n FROM versions').get().n;
      check('백업 DB에 버전 4개 (3 + 샘플 1)', vc === 4, String(vc));
      db.close();
    } catch (e) { check('스크립트 오류 없음', false, String(e.stack || e)); }
    check('콘솔 오류 없음', errs.length === 0, errs.join(' | '));
    fs.writeFileSync(`${OUT}/result.txt`, out.join('\n'));
    fs.writeFileSync(`${OUT}/last.png`, (await win.webContents.capturePage()).toPNG());
    finished = true; app.exit(0);
  });
});
require(require('path').join(__dirname, '../../../electron/main.cjs'));
