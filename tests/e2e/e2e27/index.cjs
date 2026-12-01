/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
// v1.26 좌(장비)·우(속성)·하단(목록) 바 접기
const { app, dialog } = require('electron');
const fs = require('fs');
const S = process.env.E2E_OUT || require('os').tmpdir() + '/wd-e2e', OUT = `${S}/e2e27-out`;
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
  let loads = 0;
  win.webContents.on('did-finish-load', async () => {
    loads++;
    if (loads > 1) return;
    const js = (c) => win.webContents.executeJavaScript(c);
    const shot = async (n) => fs.writeFileSync(`${OUT}/${n}.png`, (await win.webContents.capturePage()).toPNG());
    const st = () => js(`(()=>{const a=document.querySelector('.app');const w=(s)=>{const e=document.querySelector(s);return e?Math.round(e.getBoundingClientRect().width):0};return {cls:a.className,pal:!!document.querySelector('.palette')&&w('.palette'),props:w('.app > .props'),stage:w('.stage'),cables:!!document.querySelector('.cables'),left:document.querySelector('.edge-btn--left')?.getAttribute('aria-label'),right:document.querySelector('.edge-btn--right')?.getAttribute('aria-label'),bottom:document.querySelector('.edge-btn--bottom')?.getAttribute('aria-label')}})()`);
    const click = (sel) => js(`(()=>{const b=document.querySelector(${JSON.stringify(sel)});if(!b)return false;b.click();return true})()`);
    try {
      await sleep(3000);
      const s0 = await st();
      check('처음: 세 바 모두 펴짐', s0.pal > 150 && s0.props > 200 && s0.cables && s0.left === '장비 목록 접기' && s0.right === '속성 접기' && s0.bottom === '목록 접기', JSON.stringify(s0));
      await shot('open');
      // 손잡이로 접기
      await click('.edge-btn--left'); await sleep(300);
      const s1 = await st();
      check('왼쪽 손잡이: 장비 목록 접힘 → 도면이 넓어짐', !s1.pal && s1.cls.includes('app--left-off') && s1.stage > s0.stage + 150 && s1.left === '장비 목록 펴기', JSON.stringify(s1));
      await click('.edge-btn--right'); await sleep(300);
      const s2 = await st();
      check('오른쪽 손잡이: 속성 접힘', s2.props === 0 && s2.cls.includes('app--right-off') && s2.stage > s1.stage + 200 && s2.right === '속성 펴기', JSON.stringify(s2));
      await click('.edge-btn--bottom'); await sleep(300);
      const s3 = await st();
      check('하단 손잡이: 목록 접힘', !s3.cables && s3.bottom === '목록 펴기', JSON.stringify(s3));
      const flow = await js(`(()=>{const r=document.querySelector('.react-flow').getBoundingClientRect();return [Math.round(r.width),Math.round(r.height)]})()`);
      check('도면이 화면 가득', flow[0] > 1700 && flow[1] > 900, flow.join('x'));
      await shot('all-off');
      // 다시 실행해도 기억
      await sleep(300);
      win.webContents.reload();
      await new Promise((r) => win.webContents.once('did-finish-load', r)); await sleep(2500);
      const s4 = await st();
      check('다시 열어도 접힌 상태 기억', !s4.pal && s4.props === 0 && !s4.cables, JSON.stringify(s4));
      // 메뉴: 모두 펴기 / 모두 접기
      win.webContents.send('menu', 'toggleAllPanels'); await sleep(300);
      const s5 = await st();
      check('메뉴 모두 접기/펴기 → 모두 펴짐', s5.pal > 150 && s5.props > 200 && s5.cables, JSON.stringify(s5));
      win.webContents.send('menu', 'toggleAllPanels'); await sleep(300);
      const s6 = await st();
      check('한 번 더 → 모두 접힘', !s6.pal && s6.props === 0 && !s6.cables, JSON.stringify(s6));
      win.webContents.send('menu', 'toggleLeft'); await sleep(200);
      win.webContents.send('menu', 'toggleRight'); await sleep(200);
      win.webContents.send('menu', 'toggleCables'); await sleep(300);
      const s7 = await st();
      check('메뉴 왼쪽·오른쪽·하단 각각', s7.pal > 150 && s7.props > 200 && s7.cables, JSON.stringify(s7));
      // 하나만 접힌 상태에서 모두 접기는 모두 접음
      await click('.edge-btn--right'); await sleep(200);
      win.webContents.send('menu', 'toggleAllPanels'); await sleep(300);
      const s8 = await st();
      check('일부만 펴져 있어도 모두 접기', !s8.pal && s8.props === 0 && !s8.cables, JSON.stringify(s8));
      // 접힌 채로 장비 놓기(빠른 추가) 후 속성 펴면 선택 장비 보임
      win.webContents.send('menu', 'quickAdd'); await sleep(400);
      await js(`(()=>{const i=document.querySelector('.quick input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'도어 센서');i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`); await sleep(300);
      win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Return' }); await sleep(600);
      const nodes = await js(`document.querySelectorAll('.react-flow__node-device').length`);
      check('접힌 채로 빠른 추가 동작', nodes >= 1, nodes);
      await click('.edge-btn--right'); await sleep(300);
      const propTxt = await js(`document.querySelector('.app > .props')?.innerText || ''`);
      check('속성 펴면 바로 보임', propTxt.length > 0, propTxt.slice(0, 60));
      // 랙 구성도에서도 손잡이가 위에 보이고 눌림
      await js(`[...document.querySelectorAll('header button')].find(b=>b.innerText.includes('랙 구성도')).click(); 0`); await sleep(800);
      const onTop = await js(`['.edge-btn--left','.edge-btn--right'].map(s=>{const b=document.querySelector(s);if(!b)return false;const r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})`);
      check('랙 구성도: 손잡이가 맨 위에 보임', onTop.every(Boolean), JSON.stringify(onTop));
      await shot('rack');
      await js(`[...document.querySelectorAll('header button')].find(b=>b.innerText.includes('배선도')).click(); 0`); await sleep(500);
      check('저장 값 (localStorage)', (await js(`localStorage.getItem('wiring-diagram:panels')`)).includes('"right":false'));
      await click('.edge-btn--left'); await click('.edge-btn--bottom'); await sleep(300);
      await shot('restored');
    } catch (e) { check('스크립트 오류 없음', false, String(e.stack || e)); }
    check('콘솔 오류 없음', errs.length === 0, errs.join(' | '));
    fs.writeFileSync(`${OUT}/result.txt`, out.join('\n'));
    finished = true; app.exit(0);
  });
});
require(require('path').join(__dirname, '../../../electron/main.cjs'));
