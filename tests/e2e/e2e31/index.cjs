/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
// v1.30 배경 확장: PDF 도면(쪽 고르기) → 축척(PDF 1:N, 두 점) → 크기 바꿔도 실제 크기 유지 → 케이블 길이 추정(≈) → mm 실척 DXF
const { app, dialog, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const S = process.env.E2E_OUT || require('os').tmpdir() + '/wd-e2e', OUT = `${S}/e2e31-out`;
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
app.setPath('userData', `${OUT}/ud`);
dialog.showMessageBox = async () => ({ response: 1 });
const saved = [];
const handle = ipcMain.handle.bind(ipcMain);
ipcMain.handle = (ch, fn) =>
  handle(ch, ch === 'open-binary' ? async () => ({ name: 'plan.pdf', base64: fs.readFileSync(path.join(__dirname, 'plan.pdf')).toString('base64') })
    : ch === 'save-export' ? async (_e, name, data) => { saved.push({ name, data }); return `${OUT}/${name}`; } : fn);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = []; const errs = [];
const check = (n, ok, d = '') => out.push(`${ok ? 'PASS' : 'FAIL'} ${n}${d ? ' — ' + String(d).replace(/\n/g, ' ').slice(0, 300) : ''}`);
let started = false, finished = false;
app.on('before-quit', (e) => { if (!finished) e.preventDefault(); });
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  win.setSize(1800, 1100);
  win.webContents.on('console-message', (_ev, level, msg) => { if (level >= 1) fs.appendFileSync(`${OUT}/console.txt`, msg.slice(0, 300) + '\n'); if (level >= 2 && !/ResizeObserver|Security|DevTools|Warning: |TT: /.test(msg)) errs.push(msg.slice(0, 200)); });
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c);
    const shot = async (n) => fs.writeFileSync(`${OUT}/${n}.png`, (await win.webContents.capturePage()).toPNG());
    const toast = () => js(`document.querySelector('.toast')?.innerText ?? ''`);
    const bgMenu = async () => { await js(`[...document.querySelectorAll('header button')].find(b=>b.innerText.startsWith('배경')).click(); 0`); await sleep(400); };
    const clickIn = (sel, text) => js(`(()=>{const b=[...document.querySelectorAll(${JSON.stringify(sel)})].find(b=>b.innerText.trim().includes(${JSON.stringify(text)}));if(!b)return false;b.click();return true})()`);
    const setVal = (sel, v) => js(`(()=>{const i=document.querySelector(${JSON.stringify(sel)});if(!i)return false;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,${JSON.stringify(v)});i.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
    const menuText = () => js(`document.querySelector('.bg-menu')?.innerText ?? ''`);
    try {
      await sleep(3500);
      await js(`window.confirm = () => true; 0`);
      // 1) PDF 넣기 → 쪽 고르기 (2쪽)
      await bgMenu();
      check('배경 메뉴: PDF 안내', /PDF/.test(await menuText()));
      await clickIn('.bg-menu button', '도면·이미지 넣기'); for (let i = 0; i < 20 && !(await js(`!!document.querySelector('.pdfpick')`)); i++) await sleep(500); await sleep(1500);
      fs.writeFileSync(`${OUT}/toast.txt`, await toast() + ' | ' + errs.join(' | '));
      const pick = await js(`(()=>{const d=document.querySelector('.pdfpick');return d?{n:d.querySelectorAll('.pdfpick__page').length,imgs:d.querySelectorAll('.pdfpick__page img').length,name:d.querySelector('.pdfpick__name')?.innerText}:null})()`);
      check('여러 쪽 PDF → 쪽 고르기 창 (작은 그림)', pick && pick.n === 2 && pick.imgs === 2, JSON.stringify(pick));
      await shot('01-pick');
      await js(`document.querySelector('.pdfpick__page[data-page="2"]').click(); 0`); await sleep(200);
      await clickIn('.pdfpick .pe__foot button', '2쪽 넣기'); await sleep(3000);
      const bg = await js(`(()=>{const n=document.querySelector('.bgimg img');return n?{w:n.naturalWidth,h:n.naturalHeight}:null})()`);
      check('2쪽이 배경으로 (긴 변 4000px 그림)', bg && Math.max(bg.w, bg.h) === 4000 && Math.abs(bg.w / bg.h - 420 / 297) < 0.01, JSON.stringify(bg));
      await bgMenu();
      check('배경 이름에 쪽 번호', /plan\.pdf \(2쪽\)/.test(await menuText()), (await menuText()).slice(0, 60));
      // 2) PDF 축척 1:100
      await clickIn('.bg-menu button', '축척 맞추기'); await sleep(500);
      check('축척 도구: 두 점 안내 + PDF 종이 크기', /첫 점/.test(await js(`document.querySelector('.scale-tool__panel')?.innerText ?? ''`)) && /420×297mm/.test(await js(`document.querySelector('.scale-tool__panel').innerText`)));
      await setVal('.scale-tool__panel input[aria-label="도면 축척"]', '100'); await sleep(200);
      await clickIn('.scale-tool__panel button', '축척으로 적용'); await sleep(600);
      check('적용 알림', /축척을 맞췄습니다/.test(await toast()), await toast());
      check('축척 막대 표시', await js(`!!document.querySelector('.scale-bar')`), await js(`document.querySelector('.scale-bar')?.innerText`));
      await bgMenu();
      const m1 = await menuText();
      check('배경 실제 크기 42m × 29.7m (A3 1:100)', /배경 42m × 29\.7m/.test(m1), m1.match(/1칸[^\n]*/)?.[0]);
      // 3) 원래 크기 → 배경 크기가 바뀌어도 실제 크기 유지
      await clickIn('.bg-menu button', '원래 크기'); await sleep(500);
      const m2 = await menuText();
      check('배경 크기 바꿔도 실제 42m 유지 (축척이 따라감)', /배경 42m × 29\.7m/.test(m2) && m2.match(/1칸 = [^·]+/)?.[0] !== m1.match(/1칸 = [^·]+/)?.[0], `${m1.match(/1칸 = [^·]+/)?.[0]} → ${m2.match(/1칸 = [^·]+/)?.[0]}`);
      // 4) 케이블 길이 추정 (덮어쓰기)
      await js(`(()=>{const c=[...document.querySelectorAll('.bg-menu label.check')].find(l=>l.innerText.includes('덮어쓰기'));c.querySelector('input').click();return 1})()`); await sleep(100);
      await clickIn('.bg-menu button', '케이블 길이 추정'); await sleep(800);
      const t4 = await toast();
      check('케이블 길이 추정 알림', /케이블 \d+개 길이를 추정했습니다/.test(t4), t4);
      const approx = await js(`[...document.querySelectorAll('.cables tbody td.num')].filter(td=>td.innerText.includes('≈')).length`);
      const labels = await js(`[...document.querySelectorAll('.react-flow__edge-text')].filter(t=>t.textContent.includes('≈')).length`);
      check('목록·도면 라벨에 ≈ 표시', approx > 3 && labels > 3, `목록 ${approx} · 라벨 ${labels}`);
      await shot('02-estimated');
      // 5) mm 실척 DXF
      saved.length = 0;
      win.webContents.send('menu', 'exportDxf'); await sleep(2000);
      const dxf = saved.find((s) => s.name.endsWith('.dxf'))?.data ?? '';
      const ext = dxf.match(/\$EXTMAX\r\n 10\r\n([-\d.]+)\r\n 20\r\n([-\d.]+)/);
      const extMin = dxf.match(/\$EXTMIN\r\n 10\r\n([-\d.]+)/);
      const widthMm = ext && extMin ? +ext[1] - +extMin[1] : 0;
      check('DXF mm 실척 (알림, 도면 폭 m 단위 수치)', /mm 실척/.test(await toast()) && widthMm > 5000 && widthMm < 60000, `폭 ${Math.round(widthMm)}mm`);
      // 6) 두 점으로 다시 맞추기: 화면 가로 400px 를 10m 로
      await bgMenu();
      await clickIn('.bg-menu button', '다시 맞추기'); await sleep(400);
      const r = await js(`(()=>{const b=document.querySelector('.react-flow__pane').getBoundingClientRect();return {x:b.x+b.width/2-200,y:b.y+b.height/2,z:0}})()`);
      const zoom = await js(`(()=>{const t=getComputedStyle(document.querySelector('.react-flow__viewport')).transform;const m=t.match(/matrix\\(([^,]+)/);return m?+m[1]:1})()`);
      for (const dx of [0, 400]) {
        win.webContents.sendInputEvent({ type: 'mouseMove', x: Math.round(r.x + dx), y: Math.round(r.y) });
        win.webContents.sendInputEvent({ type: 'mouseDown', x: Math.round(r.x + dx), y: Math.round(r.y), button: 'left', clickCount: 1 });
        win.webContents.sendInputEvent({ type: 'mouseUp', x: Math.round(r.x + dx), y: Math.round(r.y), button: 'left', clickCount: 1 });
        await sleep(300);
      }
      const panel = await js(`document.querySelector('.scale-tool__panel')?.innerText ?? ''`);
      const units = +(panel.match(/도면 (\d+)칸/)?.[1] ?? 0);
      check('두 점 찍기 → 도면 거리 (화면 400px ÷ 확대)', Math.abs(units - 400 / zoom) <= 2, `${units}칸, 확대 ${zoom.toFixed(3)}`);
      await shot('03-two-points');
      await setVal('.scale-tool__panel input[aria-label="실제 거리"]', '10'); await js(`(()=>{const s=document.querySelector('.scale-tool__panel select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,'m');s.dispatchEvent(new Event('change',{bubbles:true}));return 1})()`); await sleep(200);
      await clickIn('.scale-tool__panel button', '적용'); await sleep(500);
      const exp = 10000 / units;
      const got = (await toast()).match(/1칸 = ([\d.]+)(mm|m)/);
      const gotMm = got ? +got[1] * (got[2] === 'm' ? 1000 : 1) : 0;
      check('두 점 + 10m → 1칸 = 10000 ÷ 칸 수', Math.abs(gotMm - exp) / exp < 0.02, `${got?.[0]} (기대 ${exp.toFixed(1)}mm)`);
      // 7) 축척 지우기
      await bgMenu();
      await clickIn('.bg-menu button', '축척 지우기'); await sleep(400);
      check('축척 지우기 → 막대 사라짐', !(await js(`!!document.querySelector('.scale-bar')`)) && /축척 맞추기…/.test(await menuText()));
    } catch (e) { check('스크립트 오류 없음', false, String(e.stack || e)); }
    check('콘솔 오류 없음', errs.length === 0, errs.join(' | '));
    fs.writeFileSync(`${OUT}/result.txt`, out.join('\n'));
    finished = true; app.exit(0);
  });
});
require(require('path').join(__dirname, '../../../electron/main.cjs'));
