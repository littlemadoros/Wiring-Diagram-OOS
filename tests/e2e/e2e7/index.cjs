/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
const { app, dialog } = require('electron');
const fs = require('fs');
const S = process.env.E2E_OUT || require('os').tmpdir() + '/wd-e2e', F = require('path').join(__dirname, '..', 'fixtures'), OUT = `${S}/e2e7-out`;
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
app.setPath('userData', `${OUT}/ud`);
const saveQueue = [];
dialog.showSaveDialog = async () => { const p = saveQueue.shift(); return p ? { canceled: false, filePath: p } : { canceled: true }; };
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
    const clickText = (sel, text) => js(`(()=>{const b=[...document.querySelectorAll(${JSON.stringify(sel)})].find(b=>b.textContent.includes(${JSON.stringify(text)}));if(!b)return false;b.click();return true})()`);
    const mouse = (type, x, y) => win.webContents.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1 });
    try {
      await sleep(3000);
      // 1) 단자도 탭
      const tabOk = await clickText('.tabs button', '단자도'); await sleep(500);
      const rows = await js(`[...document.querySelectorAll('table.terms tbody tr')].map(r=>r.innerText.replace(/\\s+/g,' '))`);
      check('단자도 탭: X1 12단자, 1번 양쪽 연결', tabOk && rows.length === 12 && rows[0].includes('C-001') && rows[0].includes('C-002'), rows[0]);
      // 2) 핀맵 연결 끝: 분전반 CB1-L → 전원 공급기 AC IN-L (단자대 통과)
      await clickText('.tabs button', '핀맵·결선'); await sleep(400);
      const ends = await js(`[...document.querySelectorAll('.elec-split--pins table')[0].querySelectorAll('tbody tr')].filter(r=>r.innerText.includes('CB1')).map(r=>r.cells[5].innerText)`);
      check('핀 경로가 단자대 통과 (CB1-L → AC IN-L)', ends[0]?.includes('AC/DC 전원 공급기 AC IN-L'), ends[0]);
      // 3) 선 번호 자동 부여 (전위)
      await clickText('.cables__head button', '선 번호 자동 부여'); await sleep(500);
      await js(`[...document.querySelectorAll('.wn__opt input')][2].click(); 0`); await sleep(300);
      const prev = await js(`[...document.querySelectorAll('.wn tbody tr')].map(r=>r.cells[0].innerText)`);
      await shot('wire-dialog');
      const lab = `${OUT}/labels.csv`; saveQueue.push(lab);
      await clickText('.wn .pe__foot button', '적용'); await sleep(600);
      check('전위 번호 미리 보기 (L 두 선이 같은 번호)', prev.filter((x) => x === 'W001').length === 2, JSON.stringify(prev));
      await clickText('.tabs button', '단자도'); await sleep(400);
      const r1 = await js(`document.querySelector('table.terms tbody tr').innerText.replace(/\\s+/g,' ')`);
      check('단자도에 선 번호 표시', r1.includes('선 W001'), r1);
      // 라벨 CSV
      await clickText('.cables__head button', '선 번호 자동 부여'); await sleep(400);
      await clickText('.wn .pe__foot button', '라벨 목록 CSV'); await sleep(800);
      const csv = fs.existsSync(lab) ? fs.readFileSync(lab, 'utf8') : '';
      check('전선 라벨 CSV', csv.includes('W001') && csv.includes('X1:1'), csv.split('\n')[1]);
      await clickText('.wn .pe__foot button', '닫기'); await sleep(300);
      // 4) 단자대 외부측에 케이블 하나 더 (CB2 → X1 외부측): 마우스로 끌기
      await js(`(()=>{document.querySelector('.react-flow__controls-fitview')?.click();return 0})()`); await sleep(600);
      const h = await js(`(()=>{const r=(sel)=>{const e=document.querySelector(sel);const b=e.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}};return {a:r('.react-flow__node[data-id="cb"] [data-handleid="out-cb-2"]'),b:r('.react-flow__node[data-id="x1"] [data-handleid="tb-a"]')}})()`);
      const before = await js(`document.querySelectorAll('.react-flow__edge').length`);
      mouse('mouseDown', h.a.x, h.a.y);
      for (let i = 1; i <= 20; i++) { mouse('mouseMove', h.a.x + ((h.b.x - h.a.x) * i) / 20, h.a.y + ((h.b.y - h.a.y) * i) / 20); await sleep(20); }
      mouse('mouseUp', h.b.x, h.b.y); await sleep(500);
      const after = await js(`document.querySelectorAll('.react-flow__edge').length`);
      check('단자대 포트에 두 번째 케이블 연결 (다른 신호 포트에서도)', after === before + 1, `${before} → ${after}`);
      // 5) 점퍼 입력
      await js(`document.querySelector('.react-flow__node[data-id="x1"] .device__head').dispatchEvent(new MouseEvent('click',{bubbles:true})); 0`); await sleep(600);
      const bi = await js(`[...document.querySelectorAll('.props label')].find(l=>l.innerText.includes('점퍼'))?.querySelector('input') ? 1 : 0`);
      if (bi) {
        await js(`(()=>{const i=[...document.querySelectorAll('.props label')].find(l=>l.innerText.includes('점퍼')).querySelector('input');i.focus();Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'4-5');i.dispatchEvent(new Event('input',{bubbles:true}));i.blur();return 1})()`);
        await sleep(500);
      }
      const r4 = await js(`[...document.querySelectorAll('table.terms tbody tr')][3]?.innerText.replace(/\\s+/g,' ')`);
      check('점퍼 4-5 입력 → 단자도 표시', !!bi && r4?.includes('4-5'), r4);
      // 6) PDF 단자도 쪽
      const pdf = `${OUT}/out.pdf`; saveQueue.push(pdf);
      win.webContents.send('menu', 'exportPdf'); await sleep(12000);
      check('PDF 저장', fs.existsSync(pdf));
      await shot('final');
    } catch (e) { check('스크립트 오류 없음', false, String(e.stack || e)); }
    check('콘솔 오류 없음', errs.length === 0, errs.join(' | '));
    fs.writeFileSync(`${OUT}/result.txt`, out.join('\n'));
    finished = true; app.exit(0);
  });
});
require(require('path').join(__dirname, '../../../electron/main.cjs'));
