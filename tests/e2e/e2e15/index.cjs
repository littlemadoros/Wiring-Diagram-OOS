/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
const { app, dialog, nativeTheme } = require('electron');
const fs = require('fs');
const S = process.env.E2E_OUT || require('os').tmpdir() + '/wd-e2e', F = require('path').join(__dirname, '..', 'fixtures'), OUT = `${S}/e2e15-out`;
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
app.setPath('userData', `${OUT}/ud`);
dialog.showMessageBox = async () => ({ response: 1 });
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
    const palette = () => js(`Object.fromEntries([...document.querySelectorAll('.palette__group')].map(g=>[g.querySelector('h3').innerText,[...g.querySelectorAll('.palette__item b')].map(b=>b.innerText)]))`);
    const order = () => js(`[...document.querySelectorAll('.palette__group h3')].map(h=>h.innerText)`);
    const readSettings = () => { try { return JSON.parse(fs.readFileSync(`${OUT}/ud/settings.json`, 'utf8')).settings; } catch { return null; } };
    try {
      await sleep(3000);
      await js(`window.confirm = () => true; 0`);
      const p0 = await palette();
      check('처음: 소스에 카메라, 젠더 묶음 있음', p0['소스']?.includes('카메라') && !!p0['젠더'], Object.keys(p0).join(','));
      // 1) ⚙ 버튼 → 장비 목록 탭
      await js(`document.querySelector('header button[aria-label="환경설정"]').click(); 0`); await sleep(1500); fs.writeFileSync(OUT + '/dbg.json', JSON.stringify(await js(`(()=>{const m=document.querySelector('.settings');const b=m.getBoundingClientRect();const cs=getComputedStyle(m);return {b:[b.x,b.y,b.width,b.height],op:cs.opacity,vis:cs.visibility,disp:cs.display,z:getComputedStyle(m.parentElement).zIndex}})()`)));
      check('⚙ → 환경설정 (장비 목록 탭)', await js(`!!document.querySelector('.settings') && document.querySelector('.settings__tabs .is-on').innerText==='장비 목록'`));
      await shot('settings-devices');
      // 카메라 빼기
      await js(`document.querySelector('.settings__table tr[data-key="camera"] input[type=checkbox]').click(); 0`); await sleep(500);
      // 젠더 묶음 빼기
      await js(`(()=>{const c=[...document.querySelectorAll('.settings__cat')].find(x=>x.querySelector('.settings__cat-name')?.innerText==='젠더');c.querySelector('input').click();return 1})()`); await sleep(400);
      // 카지노를 맨 위 근처로: 위로 여러 번
      for (let i = 0; i < 12; i++) await js(`(()=>{const c=[...document.querySelectorAll('.settings__cat')].find(x=>x.querySelector('.settings__cat-name')?.innerText==='카지노');c.querySelector('button[title="위로"]').click();return 1})()`);
      await sleep(400);
      const p1 = await palette();
      const o1 = await order();
      check('팔레트에서 카메라·젠더 묶음 빠짐', !p1['소스']?.includes('카메라') && !p1['젠더'], Object.keys(p1).join(','));
      check('묶음 순서: 카지노가 맨 위', o1[0] === '카지노', o1.join(','));
      await sleep(600);
      const st1 = readSettings();
      check('settings.json 저장 (뺀 장비·묶음·순서)', st1 && st1.hiddenTemplates.includes('camera') && st1.hiddenCategories.includes('젠더') && st1.categoryOrder[0] === '카지노', JSON.stringify(st1 && { h: st1.hiddenTemplates, c: st1.hiddenCategories, o: st1.categoryOrder.slice(0, 3) }));
      // 검색 + 뺀 것만
      await js(`(()=>{const i=document.querySelector('.settings__bar .lib__search');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'엔젤');i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`); await sleep(300);
      check('검색: 엔젤아이 슈', (await js(`document.querySelectorAll('.settings__table tbody tr[data-key]').length`)) === 1);
      // 라이브러리로 복사 (v1.25: 내 장비 템플릿 대신 장비 라이브러리)
      await clickText('.settings__table tr[data-key="casino-angel-eye"] button', '라이브러리로 복사'); await sleep(700);
      const list = JSON.parse(fs.readFileSync(`${OUT}/ud/specs.json`, 'utf8')).specs;
      check('라이브러리로 복사 (분류 카지노 유지, 기종 코드)', list.length === 1 && list[0].name === '엔젤아이 슈' && list[0].data.category === '카지노' && !!list[0].info?.code, JSON.stringify(list.map((t) => [t.name, t.data.category, t.info?.code])));
      await js(`(()=>{const i=document.querySelector('.settings__bar .lib__search');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'');i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`); await sleep(200);
      // 라이브러리 장비는 체크 없음(늘 보임) + 고치기·지우기
      const userRow = await js(`(()=>{const r=document.querySelector('.settings__table tbody tr[data-key^="spec:"]');return r?{lock:!!r.querySelector('.settings__lock'),kind:r.querySelector('.settings__kind')?.innerText,btns:[...r.querySelectorAll('button')].map(b=>b.innerText)}:null})()`);
      check('라이브러리 행: 늘 보임 표시 + 고치기·지우기', userRow?.lock && userRow.kind === '라이브러리' && userRow.btns.includes('지우기') && userRow.btns.includes('고치기'), JSON.stringify(userRow));
      // 2) 일반 탭
      await clickText('.settings__tabs button', '일반'); await sleep(300);
      const setField = (label, v, tag = 'input') => js(`(()=>{const l=[...document.querySelectorAll('.settings__general label.field')].find(l=>l.innerText.includes(${JSON.stringify(label)}));const i=l.querySelector('${tag}');const proto=${tag === 'select' ? 'HTMLSelectElement' : 'HTMLInputElement'}.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(i,${JSON.stringify(v)});i.dispatchEvent(new Event(${tag === 'select' ? "'change'" : "'input'"},{bubbles:true}));return 1})()`);
      await setField('작성자', '작은항해자');
      await setField('현장', '제주 테스트 현장');
      await setField('PDF 용지', 'A4', 'select');
      await setField('놓을 때 표시 크기', 'icon', 'select');
      await setField('테마', 'dark', 'select');
      await js(`[...document.querySelectorAll('.settings__general label.check')].find(l=>l.innerText.includes('미니맵')).querySelector('input').click(); 0`);
      await sleep(500);
      check('테마 어둡게: 화면·메뉴(nativeTheme)', (await js(`document.documentElement.dataset.theme`)) === 'dark' && nativeTheme.themeSource === 'dark' && (await js(`getComputedStyle(document.body).backgroundColor`)) === 'rgb(11, 17, 32)');
      check('미니맵 끄기', !(await js(`!!document.querySelector('.react-flow__minimap')`)));
      await shot('settings-general-dark');
      await clickText('.settings__tabs button', '정보'); await sleep(500);
      const path = await js(`document.querySelector('.settings__path')?.innerText`);
      check('정보 탭: 저장 위치', path && path.endsWith('/ud'), path);
      await clickText('.settings .pe__foot button', '닫기'); await sleep(300);
      // 3) 새 도면 기본값
      win.webContents.send('menu', 'new'); await sleep(800);
      await js(`document.querySelector('.react-flow__pane').click(); 0`); await sleep(300);
      const meta = await js(`[...document.querySelectorAll('.props input, .props select')].map(i=>i.value).join('|')`);
      check('새 도면: 작성자·현장·A4 기본값', meta.includes('작은항해자') && meta.includes('제주 테스트 현장') && meta.includes('A4'), meta);
      // 4) 새 장비는 아이콘
      await js(`(()=>{const it=[...document.querySelectorAll('.palette__item')].find(x=>x.querySelector('b')?.innerText==='도어 센서');const dt=new DataTransfer();it.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:dt}));const k=dt.getData('application/x-wiring-template');const c=document.querySelector('.react-flow__pane');const b=c.getBoundingClientRect();const d2=new DataTransfer();d2.setData('application/x-wiring-template',k);const o={bubbles:true,cancelable:true,clientX:b.x+b.width*0.5,clientY:b.y+b.height*0.5,dataTransfer:d2};c.dispatchEvent(new DragEvent('dragover',o));c.dispatchEvent(new DragEvent('drop',o));return 1})()`); await sleep(500);
      await js(`document.querySelector('.react-flow__pane').click(); 0`); await sleep(400);
      check('새로 놓은 장비는 아이콘 칩', await js(`!!document.querySelector('.react-flow__node-device .device-chip')`));
      // 5) 빠른 추가(Ctrl+K)에서도 뺀 장비 안 보임
      win.webContents.send('menu', 'quickAdd'); await sleep(400);
      await js(`(()=>{const i=document.querySelector('.quick input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'젠더');i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`); await sleep(300);
      const qn = await js(`document.querySelectorAll('.quick li:not(.quick__empty)').length`);
      check('빠른 추가에서 뺀 젠더 안 나옴', qn === 0, qn);
      win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' }); await sleep(200);
      // 6) 메뉴로 열기 + 기본 목록으로 되돌리기
      win.webContents.send('menu', 'settings'); await sleep(400);
      await clickText('.settings__cats button', '기본 목록으로 되돌리기'); await sleep(500);
      const o2 = await order(); const p2 = await palette();
      check('기본 목록으로 되돌리기: 카메라·젠더 다시, 순서 처음대로', p2['소스']?.includes('카메라') && !!p2['젠더'] && o2[0] === '내 장비', o2.slice(0, 3).join(','));
      // 7) 테마 밝게
      await clickText('.settings__tabs button', '일반'); await sleep(200);
      await setField('테마', 'light', 'select'); await sleep(300);
      check('테마 밝게', (await js(`document.documentElement.dataset.theme`)) === 'light' && nativeTheme.themeSource === 'light');
      await js(`document.querySelector('.settings .icon-btn[aria-label="닫기"]').click(); 0`);
    } catch (e) { check('스크립트 오류 없음', false, String(e.stack || e)); }
    check('콘솔 오류 없음', errs.length === 0, errs.join(' | '));
    fs.writeFileSync(`${OUT}/result.txt`, out.join('\n'));
    finished = true; app.exit(0);
  });
});
require(require('path').join(__dirname, '../../../electron/main.cjs'));
