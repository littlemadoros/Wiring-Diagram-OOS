/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
// 전기 점검 화면: 전원·점검 탭, 회로 표, 포트 전기 상세, 퓨즈 오류, 핀맵 붙여넣기, 접지, 케이블 허용 전류, PDF
// 예제 도면: tests/e2e/fixtures/game-cabinet.wdg (일반 예제, 실제 기종 자료 아님)
const { app, dialog } = require('electron');
const fs = require('fs');
const S = process.env.E2E_OUT || require('os').tmpdir() + '/wd-e2e', F = require('path').join(__dirname, '..', 'fixtures'), OUT = `${S}/e2e5-out`;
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
  win.setSize(1800, 1100);
  win.webContents.on('console-message', (_ev, level, msg) => { if (level >= 2 && !/ResizeObserver|Security|DevTools/.test(msg)) errs.push(msg.slice(0, 200)); });
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c);
    const menu = async (c, w = 700) => { win.webContents.send('menu', c); await sleep(w); };
    const shot = async (n) => fs.writeFileSync(`${OUT}/${n}.png`, (await win.webContents.capturePage()).toPNG());
    const clickText = (sel, text) => js(`(()=>{const b=[...document.querySelectorAll(${JSON.stringify(sel)})].find(b=>b.textContent.includes(${JSON.stringify(text)}));if(!b)return false;b.click();return true})()`);
    const setVal = (sel, v, idx = 0) => js(`(()=>{const i=document.querySelectorAll(${JSON.stringify(sel)})[${idx}];const proto=i.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(i,${JSON.stringify(v)});i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`);
    try {
      await sleep(3000);
      // 점검 탭
      await clickText('.tabs button', '전원·점검'); await sleep(500);
      const iss = await js(`[...document.querySelectorAll('.iss li')].map(l=>l.innerText.replace(/\\s+/g,' '))`);
      check('전원·점검 탭: 점검 결과 표시 (보조 AC 정격 80% 초과 주의)', iss.length > 0 && iss[0].includes('보조 AC') && iss[0].includes('93%'), iss[0]);
      const circ = await js(`document.querySelectorAll('.elec-split table tbody tr').length`);
      check('전원 회로 표: 공급 포트 6개', circ === 6, String(circ));
      await shot('elec-tab');
      // 회로 행 클릭 → AC 모듈 선택 → 포트 상세
      await js(`[...document.querySelectorAll('.elec-split table tbody tr')].find(r=>r.innerText.includes('AC 모듈')).click(); 0`); await sleep(1200);
      check('회로 클릭 → 장비 선택', (await js(`document.querySelector('.props input')?.value`)) === 'AC 모듈');
      await js(`document.querySelectorAll('.port-block .port-more')[0].click(); 0`); await sleep(400);
      const det = await js(`document.querySelector('.port-detail')?.innerText.replace(/\\s+/g,' ')`);
      const vals = await js(`[...document.querySelectorAll('.port-detail input, .port-detail select')].map(i=>i.value)`);
      check('AC IN 상세: AC 100~240V, 10A 퓨즈', vals.includes('AC') && vals.includes('100') && vals.includes('240') && vals.includes('10') && vals.includes('fuse'), JSON.stringify(vals));
      await shot('port-detail');
      // 입력 보호 정격을 0.1A로 낮추면 오류
      const idx = await js(`[...document.querySelectorAll('.port-detail input')].findIndex(i=>i.value==='10')`);
      await js(`(()=>{const i=[...document.querySelectorAll('.port-detail input')][${idx}];i.focus();Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'0.1');i.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText'}));i.blur();return 1})()`);
      await sleep(600);
      const errBadge = await js(`document.querySelector('.tab-badge--err')?.textContent`);
      check('퓨즈 0.1A로 낮추면 오류 표시', errBadge === '1', String(errBadge));
      // 핀맵 편집: 붙여넣기
      await clickText('.port-detail button', '핀맵 편집'); await sleep(500);
      await js(`document.querySelector('.tbl__paste').open=true; 0`);
      await setVal('.tbl__paste textarea', '핀\t이름\t색\n1\tL\t갈색\n2\tN\t청색\n3\tPE\t녹황');
      await clickText('.tbl__paste button', '아래에 추가'); await sleep(300);
      await shot('pin-dialog');
      await clickText('.tbl .pe__foot button', '저장'); await sleep(500);
      check('핀맵 붙여넣기 → 3핀', (await js(`document.querySelector('.port-detail__pins')?.innerText`))?.includes('3핀'));
      await clickText('.tabs button', '핀맵·결선'); await sleep(400);
      check('핀맵·결선 탭', (await js(`document.querySelectorAll('.elec-split table')[0].querySelectorAll('tbody tr').length`)) === 3);
      // 접지 입력
      const g = await js(`!!document.querySelector('.props')?.innerText.includes('접지 방식')`);
      check('장비 접지 입력란', g);
      // 케이블 결선표 + 자동 결선: 현장 → AC 모듈 케이블 선택
      await clickText('.tabs button', '케이블 목록'); await sleep(300);
      await js(`[...document.querySelectorAll('.cables__scroll tbody tr')].find(r=>r.innerText.includes('매장 AC 전원')).click(); 0`); await sleep(600);
      check('케이블 속성: 전선 굵기·허용 전류', (await js(`document.querySelector('.props').innerText`)).includes('허용 전류'));
      // PDF
      const pdf = `${OUT}/out.pdf`; saveQueue.push(pdf);
      await menu('exportPdf', 12000);
      check('PDF 저장', fs.existsSync(pdf));
      await shot('final');
    } catch (e) { check('스크립트 오류 없음', false, String(e.stack || e)); }
    check('콘솔 오류 없음', errs.length === 0, errs.join(' | '));
    fs.writeFileSync(`${OUT}/result.txt`, out.join('\n'));
    finished = true; app.exit(0);
  });
});
require(require('path').join(__dirname, '../../../electron/main.cjs'));
