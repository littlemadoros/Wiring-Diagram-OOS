/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
const { app, dialog } = require('electron');
const fs = require('fs');
const S = process.env.E2E_OUT || require('os').tmpdir() + '/wd-e2e', F = require('path').join(__dirname, '..', 'fixtures'), OUT = `${S}/e2e13-out`;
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
    const mouse = (type, x, y) => win.webContents.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1 });
    const drag = async (a, b, steps = 15) => { mouse('mouseDown', a.x, a.y); for (let i = 1; i <= steps; i++) { mouse('mouseMove', a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps); await sleep(20); } mouse('mouseUp', b.x, b.y); await sleep(500); };
    const fit = async () => { await js(`document.querySelector('.react-flow__controls-fitview')?.click(); 0`); await sleep(700); };
    const tab = async (name) => { await js(`[...document.querySelectorAll('.pagetab')].find(t=>t.innerText.includes(${JSON.stringify(name)}))?.querySelector('button')?.click(); 0`); await sleep(700); await fit(); };
    try {
      await sleep(3000);
      const groups = Object.fromEntries(await js(`[...document.querySelectorAll('.palette__group')].map(g=>[g.querySelector('h3').innerText, g.querySelectorAll('.palette__item').length])`));
      check('팔레트: PC·주변기기 / 젠더 / 카지노 묶음', groups['PC·주변기기'] >= 7 && groups['젠더'] >= 10 && groups['카지노'] >= 9, JSON.stringify(groups));
      const order = await js(`[...document.querySelectorAll('.palette__group h3')].map(h=>h.innerText).join(',')`);
      check('묶음 순서 (소스 → PC·주변기기 → 변환/분배 → 젠더)', /소스,PC·주변기기,변환\/분배,젠더/.test(order), order);
      const tabs = await js(`[...document.querySelectorAll('.pagetab')].map(t=>t.innerText.replace(/\\s+/g,' ')).join('|')`);
      check('예제 도면: 페이지 3개', (tabs.match(/바카라 테이블|운영실 KVM|슬롯 SAS/g) || []).length === 3, tabs);
      await tab('바카라 테이블'); await shot('p1-table');
      check('바카라 테이블: 장비 8대', (await js(`document.querySelectorAll('.react-flow__node-device').length`)) === 8);
      await tab('운영실 KVM'); await shot('p2-kvm');
      // 신호 경로: 운영 PC 1 선택 → DP→HDMI 젠더 지나 보조 모니터 2까지
      await js(`(()=>{const n=[...document.querySelectorAll('.react-flow__node-device')].find(n=>n.querySelector('.device__name')?.innerText==='운영 PC 1');n.querySelector('.device__head').dispatchEvent(new MouseEvent('click',{bubbles:true,view:window}));return 1})()`); await sleep(600);
      const lit = await js(`[...document.querySelectorAll('.react-flow__node-device.lit, .react-flow__node-device:not(.dim)')].map(n=>n.querySelector('.device__name')?.innerText)`);
      check('신호 경로: 운영 PC 1 → DP→HDMI 젠더 → 보조 모니터 2, DisplayLink → 보조 모니터 1', lit.includes('보조 모니터 2') && lit.includes('DP→HDMI 젠더') && lit.includes('보조 모니터 1'), JSON.stringify(lit));
      await shot('p2-trace');
      await js(`document.querySelector('.react-flow__pane').click(); 0`);
      await tab('슬롯 SAS'); await shot('p3-slot');
      // 전원·점검 탭: 변환기 목록에 DisplayLink, 젠더는 없음
      await js(`[...document.querySelectorAll('.tabs button')].find(b=>b.innerText.includes('전원'))?.click(); 0`); await sleep(500);
      const conv = await js(`document.querySelector('.report, .cables')?.innerText || ''`);
      check('점검 탭 변환기: DisplayLink 있음, 젠더 없음', /USB→HDMI \(DisplayLink\)/.test(conv) && !/DP→HDMI 젠더/.test(conv), conv.slice(0, 200).replace(/\n/g, ' '));
      // 새 장비 끌어 놓기 + 연결: 운영 PC → USB→HDMI 어댑터
      win.webContents.send('menu', 'new'); await sleep(800);
      const dropKey = async (label, fx, fy) => { await js(`(()=>{const it=[...document.querySelectorAll('.palette__item')].find(x=>x.querySelector('b')?.innerText===${JSON.stringify(label)});const dt=new DataTransfer();it.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:dt}));const k=dt.getData('application/x-wiring-template');const c=document.querySelector('.react-flow__pane');const b=c.getBoundingClientRect();const d2=new DataTransfer();d2.setData('application/x-wiring-template',k);const o={bubbles:true,cancelable:true,clientX:b.x+b.width*${fx},clientY:b.y+b.height*${fy},dataTransfer:d2};c.dispatchEvent(new DragEvent('dragover',o));c.dispatchEvent(new DragEvent('drop',o));return 1})()`); await sleep(500); };
      await dropKey('운영 PC', 0.25, 0.4);
      await dropKey('USB 3.0 → HDMI 어댑터', 0.6, 0.4);
      const hs = await js(`(()=>{const r={};document.querySelectorAll('.react-flow__node-device').forEach(n=>{n.querySelectorAll('.react-flow__handle').forEach(h=>{const b=h.getBoundingClientRect();r[n.querySelector('.device__name')?.innerText+'|'+h.dataset.handleid]={x:b.x+b.width/2,y:b.y+b.height/2}})});return r})()`);
      const a = hs['운영 PC|io-usb-1'], b = hs['USB 3.0 → HDMI 어댑터|in-usb'];
      if (a && b) await drag(a, b);
      check('운영 PC USB → DisplayLink USB 3.0 IN 연결', !!a && !!b && (await js(`document.querySelectorAll('.react-flow__edge').length`)) === 1, JSON.stringify(Object.keys(hs)));
    } catch (e) { check('스크립트 오류 없음', false, String(e.stack || e)); }
    check('콘솔 오류 없음', errs.length === 0, errs.join(' | '));
    fs.writeFileSync(`${OUT}/result.txt`, out.join('\n'));
    finished = true; app.exit(0);
  });
});
require(require('path').join(__dirname, '../../../electron/main.cjs'));
