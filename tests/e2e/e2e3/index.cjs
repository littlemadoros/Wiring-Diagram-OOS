/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
const { app, dialog } = require('electron');
const fs = require('fs');
const S = process.env.E2E_OUT || require('os').tmpdir() + '/wd-e2e', F = require('path').join(__dirname, '..', 'fixtures');
app.setPath('userData', `${S}/e2e3-ud-${Date.now()}`);
dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [`${F}/bp.jpg`] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = [];
const check = (n, ok, d = '') => out.push(`${ok ? 'PASS' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`);
let started = false, finished = false;
app.on('before-quit', (e) => { if (!finished) e.preventDefault(); });
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  win.setSize(1700, 1050);
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c);
    const key = async (keyCode, modifiers = []) => { win.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers }); win.webContents.sendInputEvent({ type: 'char', keyCode, modifiers }); win.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers }); await sleep(200); };
    const click = async (x, y) => { win.webContents.sendInputEvent({ type: 'mouseDown', x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1 }); await sleep(30); win.webContents.sendInputEvent({ type: 'mouseUp', x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1 }); await sleep(250); };
    const rect = async (sel) => js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const b=e.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2,w:b.width,h:b.height,l:b.x,t:b.y}})()`);
    const nodes = () => js(`document.querySelectorAll('.react-flow__node-device').length`);
    try {
      await sleep(2500);
      // 사진 편집 창이 열린 상태에서 Delete/Backspace/Ctrl+Z가 뒤의 도면에 영향 없음
      win.webContents.send('menu', 'new'); await sleep(800);
      const pane = await rect('.react-flow__pane');
      for (const [dx, q] of [[-250, '매트릭스'], [250, '프리뷰']]) {
        const x = Math.round(pane.x + dx), y = Math.round(pane.y - 100);
        win.webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 }); win.webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
        win.webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 2 }); win.webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 2 });
        await sleep(300);
        for (const ch of q) { win.webContents.sendInputEvent({ type: 'char', keyCode: ch }); await sleep(20); }
        await sleep(200); await key('Enter'); await sleep(300);
      }
      const head = await rect('.react-flow__node-device .device__head');
      await click(head.x, head.y);
      const n0 = await nodes();
      await js(`[...document.querySelectorAll('.props button')].find(b=>b.textContent.includes('장비 사진 넣기')).click(); 0`);
      await sleep(1500);
      const ph = await rect('.pe__photo');
      await click(ph.l + ph.w * 0.2, ph.t + ph.h * 0.3); // 포트 하나 찍기
      await key('Delete'); await key('Backspace'); await key('z', ['control']);
      check('편집 창에서 Delete/Backspace/Ctrl+Z가 도면 장비를 지우지 않음', (await nodes()) === n0 && await js(`!!document.querySelector('.pe')`), `${n0} → ${await nodes()}`);
      // 폭 입력: 900 입력 가능
      await js(`(()=>{const i=document.querySelector('.pe__opts input[type=number]');i.focus();i.select();return 0})()`);
      for (const ch of '900') { win.webContents.sendInputEvent({ type: 'char', keyCode: ch }); await sleep(30); }
      await key('Enter');
      check('사진 폭 900 입력', (await js(`document.querySelector('.pe__opts input[type=number]').value`)) === '900');
      // Esc → 확인 창(가짜: 취소) → 그대로 열림
      await js(`window.confirm = () => false; 0`);
      await key('Escape');
      check('변경 후 Esc는 확인을 묻고, 취소하면 창 유지', await js(`!!document.querySelector('.pe')`));
      await js(`[...document.querySelectorAll('.pe__foot button')].find(b=>b.textContent==='저장').click(); 0`);
      await sleep(600);
      check('저장하면 사진 장비로 표시', (await js(`document.querySelectorAll('.panel-photo').length`)) === 1);

      // 랙 높이: 42 → "24" 입력 중 장비가 빠지지 않음
      win.webContents.send('menu', 'viewRack'); await sleep(800);
      // 랙 하나 추가 후 장비를 40U에 넣어 둠
      await js(`[...document.querySelectorAll('button')].find(b=>b.textContent.includes('랙 추가'))?.click(); 0`); await sleep(400);
      win.webContents.send('menu', 'viewDiagram'); await sleep(600);
      const h2 = await rect('.react-flow__node-device .device__head'); await click(h2.x, h2.y);
      await js(`(()=>{const s=[...document.querySelectorAll('.props select')].find(s=>[...s.options].some(o=>o.textContent.startsWith('랙')));const v=[...s.options].find(o=>o.textContent.startsWith('랙')).value;const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;set.call(s,v);s.dispatchEvent(new Event('change',{bubbles:true}));return 0})()`);
      await sleep(400);
      win.webContents.send('menu', 'viewRack'); await sleep(800);
      const placedBefore = await js(`document.querySelectorAll('.rack .rack__dev').length`);
      await js(`(()=>{const i=document.querySelector('.rack__h input');i.focus();i.select();return 0})()`);
      for (const ch of '24') { win.webContents.sendInputEvent({ type: 'char', keyCode: ch }); await sleep(60); }
      await sleep(300);
      const mid = await js(`document.querySelectorAll('.rack .rack__dev').length`);
      await key('Enter'); await sleep(400);
      const rackH = await js(`document.querySelector('.rack__h input').value`);
      check('랙 높이 입력 중 장비가 빠지지 않음', placedBefore === 1 && mid === placedBefore && rackH === '24', `before=${placedBefore} mid=${mid} h=${rackH}`);
      win.webContents.send('menu', 'viewDiagram'); await sleep(800);

      // 페이지 이름 바꾸기 Esc 취소
      const tab = await rect('.pagetab.is-on button');
      win.webContents.sendInputEvent({ type: 'mouseDown', x: Math.round(tab.x), y: Math.round(tab.y), button: 'left', clickCount: 1 });
      win.webContents.sendInputEvent({ type: 'mouseUp', x: Math.round(tab.x), y: Math.round(tab.y), button: 'left', clickCount: 1 });
      win.webContents.sendInputEvent({ type: 'mouseDown', x: Math.round(tab.x), y: Math.round(tab.y), button: 'left', clickCount: 2 });
      win.webContents.sendInputEvent({ type: 'mouseUp', x: Math.round(tab.x), y: Math.round(tab.y), button: 'left', clickCount: 2 });
      await sleep(300);
      const before = await js(`document.querySelector('.pagetab input')?.value`);
      for (const ch of 'XYZ') { win.webContents.sendInputEvent({ type: 'char', keyCode: ch }); await sleep(30); }
      await key('Escape');
      const after = await js(`document.querySelector('.pagetab.is-on button')?.textContent`);
      check('페이지 이름 편집 Esc로 취소', before && !after.includes('XYZ'), `${before} → ${after}`);
    } catch (e) { check('스크립트 오류 없음', false, String(e.stack || e)); }
    fs.writeFileSync(`${S}/e2e3.log`, out.join('\n'));
    finished = true; app.exit(0);
  });
});
require(require('path').join(__dirname, '../../../electron/main.cjs'));
