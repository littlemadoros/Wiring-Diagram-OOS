/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
// v1.28 다국어: 환경설정에서 English로 → 다시 불러오기·열던 도면 다시 열기, 메뉴·화면·PDF·CSV 영어, 한국어로 되돌리기
const { app, dialog, ipcMain, Menu } = require('electron');
const fs = require('fs');
const S = process.env.E2E_OUT || require('os').tmpdir() + '/wd-e2e', OUT = `${S}/e2e29-out`;
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
app.setPath('userData', `${OUT}/ud`);
dialog.showMessageBox = async () => ({ response: 1 });
let pdfHtml = '';
let csvText = '';
const handle = ipcMain.handle.bind(ipcMain);
ipcMain.handle = (ch, fn) =>
  handle(ch, ch === 'export-pdf' ? async (_e, html) => { pdfHtml = html; return null; } : ch === 'save-export' ? async (_e, a) => { if (typeof a?.content === 'string') csvText = a.content; else if (a && typeof a === 'object') csvText = String(a.data ?? a.text ?? ''); return null; } : fn);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = []; const errs = [];
const step = (m) => fs.appendFileSync(`${OUT}/progress.txt`, m + '\n');
const check = (n, ok, d = '') => step(n) || out.push(`${ok ? 'PASS' : 'FAIL'} ${n}${d ? ' — ' + String(d).replace(/\n/g, ' ').slice(0, 300) : ''}`);
const HANGUL = /[가-힣]/g;
let started = false, finished = false;
app.on('before-quit', (e) => { if (!finished) e.preventDefault(); });
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  win.setSize(1800, 1100);
  win.webContents.on('console-message', (_ev, level, msg) => { if (level >= 2 && !/ResizeObserver|Security|DevTools/.test(msg)) errs.push(msg.slice(0, 200)); });
  const js = (c) => win.webContents.executeJavaScript(c);
  const menu = async (cmd, ms = 900) => { win.webContents.send('menu', cmd); await sleep(ms); };
  const shot = async (n) => fs.writeFileSync(`${OUT}/${n}.png`, (await win.webContents.capturePage()).toPNG());
  const loaded = () => new Promise((r) => win.webContents.once('did-finish-load', r));
  const menuLabels = () => Menu.getApplicationMenu().items.map((i) => i.label);
  const menuSub = (i) => Menu.getApplicationMenu().items[i].submenu.items.filter((x) => x.label).map((x) => x.label);
  /** 화면 글자 중 한글 (사용자 데이터 칸 input 값은 innerText 에 안 들어감) */
  const hangulIn = (sel) => js(`(()=>{const t=[...document.querySelectorAll(${JSON.stringify(sel)})].map(e=>e.innerText).join('\\n');return (t.match(/[\\uac00-\\ud7a3]+[^\\n]{0,20}/g)||[]).slice(0,15)})()`);
  win.webContents.once('did-finish-load', async () => {
    try {
      await sleep(3000);
      await js(`window.confirm = () => true; 0`);
      check('처음: 한국어 메뉴', menuLabels().join(',').includes('파일(&F)'), menuLabels().join(','));
      // 샘플을 보관함에 저장 → 언어를 바꿔도 다시 열리는지
      step('save'); await menu('save', 1800);
      const title0 = await js(`document.title`);
      // 1) 환경설정 → 일반 → Language: English
      await menu('settings', 600);
      await js(`[...document.querySelectorAll('.settings__tabs button')].find(b=>b.innerText.includes('일반')).click(); 0`); await sleep(300);
      const reload = loaded();
      await js(`(()=>{const s=document.querySelector('select[aria-label="Language"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,'en');s.dispatchEvent(new Event('change',{bubbles:true}));return 1})()`);
      step('waiting reload'); await Promise.race([reload, sleep(8000).then(async () => { step('NO RELOAD errs=' + errs.join(' | ') + ' sel=' + (await js(`document.querySelector('select[aria-label="Language"]')?.value + ' tabs=' + document.querySelector('.settings__tabs .is-on')?.innerText`))); })]); step('reloaded'); await sleep(3500);
      await js(`window.confirm = () => true; 0`);
      check('English: 메뉴', menuLabels().join(',') === '&File,&Edit,&View,&Help', menuLabels().join(','));
      check('English: 파일 메뉴 항목', menuSub(0).includes('New drawing') && menuSub(0).includes('Drawing vault...') && !menuSub(0).some((l) => HANGUL.test(l)), menuSub(0).slice(0, 6).join(' | '));
      check('English: 보기 메뉴에 한글 없음', !menuSub(2).some((l) => /[가-힣]/.test(l)), menuSub(2).filter((l) => /[가-힣]/.test(l)).join(' | '));
      const s = JSON.parse(fs.readFileSync(`${OUT}/ud/settings.json`, 'utf8'));
      check('환경설정 파일에 language: en', (s.settings || s).language === 'en');
      const title1 = await js(`document.title`);
      check('열던 도면을 다시 엶 (제목·보관함 버전)', /\(v1\)/.test(title1) && title1.includes('Wiring Diagram'), `${title0} → ${title1}`);
      await menu('sample', 1800); // 영어 화면에서 연 샘플은 기본 장비 이름도 영어
      await js(`window.confirm = () => true; 0`);
      await shot('en-main');
      const tb = await js(`document.querySelector('header').innerText`);
      check('English: 도구 막대', /New drawing/.test(tb) && /Vault/.test(tb) && /Export PDF/.test(tb), tb.replace(/\n/g, ' ').slice(0, 200));
      const hAll = await hangulIn('.app');
      check('English: 샘플을 연 화면 전체에 한글 없음', hAll.length === 0, hAll.join(' | '));
      const pal = await js(`[...document.querySelectorAll('.palette__group h3')].map(h=>h.innerText).slice(0,5).join(',')`);
      check('팔레트 묶음 이름 영어 (데이터는 그대로)', /My devices/.test(pal) && /Sources?|Source/.test(pal + ' ' + (await js(`document.querySelector('.palette').innerText`))), pal);
      // 도면 정보 패널
      await js(`document.querySelector('.react-flow__pane').dispatchEvent(new MouseEvent('click',{bubbles:true})); 0`); await sleep(400);
      const props = await js(`document.querySelector('.app > .props').innerText`);
      check('English: 도면 정보 패널', /Drawing info/i.test(props) && /Drawing No\./.test(props), props.slice(0, 120));
      const hProps = await hangulIn('.app > .props');
      check('English: 도면 정보 패널에 한글 없음', hProps.length === 0, hProps.join(' | '));
      // 장비 선택 → 속성
      await js(`document.querySelector('.react-flow__node-device').click(); 0`); await sleep(500);
      const hDev = await hangulIn('.app > .props');
      const hDevUi = hDev.filter((x) => !/^(장비실|메인홀|랙\d|관제실)/.test(x));
      check('English: 장비 속성 패널 글자 (한글은 도면 데이터만: 위치·페이지·랙 이름)', hDevUi.length === 0, hDevUi.join(' | '));
      await shot('en-device');
      // 보관함·환경설정 창
      await menu('library', 1200);
      const hLib = await hangulIn('.lib');
      check('English: 보관함 창', (await js(`document.querySelector('.lib h2').innerText`)) === 'Drawing vault' && hLib.filter((x) => !/배선도|메인홀|장비/.test(x)).length === 0, hLib.join(' | '));
      await shot('en-vault');
      await js(`document.querySelector('.lib .icon-btn[aria-label="Close"]').click(); 0`); await sleep(300);
      await menu('settings', 600);
      const hSet = await hangulIn('.settings__tabs, .settings__cats');
      check('English: 환경설정 탭·묶음', hSet.length === 0, hSet.join(' | '));
      await js(`document.querySelector('.settings .icon-btn[aria-label="Close"]')?.click(); 0`); await sleep(300);
      // PDF 표제란
      await menu('exportPdf', 2500);
      check('PDF: 영어 머리글 (Cable list · Drawing No.)', /Cable list/.test(pdfHtml) && /Drawing No\./.test(pdfHtml) && /lang="en"/.test(pdfHtml), pdfHtml ? 'html 있음' : 'html 없음');
      const pdfH = (pdfHtml.replace(/<td[^>]*>[\s\S]*?<\/td>/g, '').replace(/<title>[\s\S]*?<\/title>/, '').replace(/<small>[\s\S]*?<\/small>/g, '').replace(/<h3>[\s\S]*?<\/h3>/g, '').match(/[가-힣]+/g) || []).slice(0, 10);
      check('PDF: 머리글·제목에 한글 없음 (표 칸 데이터 제외)', pdfH.length === 0, pdfH.join(' '));
      // 장비 라이브러리 CSV 열 이름 영어 → 다시 가져오기 가능 (단위 시험으로도 확인)
      // 2) 한국어로 되돌리기
      await menu('settings', 600);
      await js(`[...document.querySelectorAll('.settings__tabs button')].find(b=>b.innerText.includes('General')).click(); 0`); await sleep(300);
      const reload2 = loaded();
      await js(`(()=>{const s=document.querySelector('select[aria-label="Language"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,'ko');s.dispatchEvent(new Event('change',{bubbles:true}));return 1})()`);
      await reload2; await sleep(3500);
      check('한국어로 되돌림: 메뉴·도구 막대', menuLabels()[0] === '파일(&F)' && /새 도면/.test(await js(`document.querySelector('header').innerText`)));
      await shot('ko-back');
    } catch (e) { check('스크립트 오류 없음', false, String(e.stack || e)); }
    check('콘솔 오류 없음', errs.length === 0, errs.join(' | '));
    fs.writeFileSync(`${OUT}/result.txt`, out.join('\n'));
    finished = true; app.exit(0);
  });
});
require(require('path').join(__dirname, '../../../electron/main.cjs'));
