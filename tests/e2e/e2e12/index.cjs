/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
const { app, dialog } = require('electron');
const fs = require('fs');
const S = process.env.E2E_OUT || require('os').tmpdir() + '/wd-e2e', F = require('path').join(__dirname, '..', 'fixtures'), OUT = `${S}/e2e12-out`;
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
app.setPath('userData', `${OUT}/ud`);
const saveQueue = [];
dialog.showSaveDialog = async () => { const p = saveQueue.shift(); return p ? { canceled: false, filePath: p } : { canceled: true }; };
dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [`${__dirname}/floor.png`] });
dialog.showMessageBox = async () => ({ response: 1 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = []; const errs = [];
const check = (n, ok, d = '') => (step = n, out.push(`${ok ? 'PASS' : 'FAIL'} ${n}${d ? ' — ' + String(d).replace(/\n/g, ' ') : ''}`));
let started = false, finished = false;
app.on('before-quit', (e) => { if (!finished) e.preventDefault(); });
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  win.setSize(1800, 1100);
  let step = '';
  win.webContents.on('console-message', (_ev, level, msg, line, src) => { if (level >= 2 && !/ResizeObserver|Security|DevTools/.test(msg)) errs.push(`[${step}] ` + msg.slice(0, 200) + ` @${String(src).slice(-40)}:${line}`); });
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c);
    const shot = async (n) => fs.writeFileSync(`${OUT}/${n}.png`, (await win.webContents.capturePage()).toPNG());
    const mouse = (type, x, y, cc = 1) => win.webContents.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: 'left', clickCount: cc });
    const drag = async (a, b, steps = 15) => { mouse('mouseDown', a.x, a.y); for (let i = 1; i <= steps; i++) { mouse('mouseMove', a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps); await sleep(20); } mouse('mouseUp', b.x, b.y); await sleep(500); };
    const clickText = (sel, text) => js(`(()=>{const b=[...document.querySelectorAll(${JSON.stringify(sel)})].find(b=>b.textContent.includes(${JSON.stringify(text)}));if(!b)return false;b.click();return true})()`);
    const openMenu = async () => { if (!(await js(`!!document.querySelector('.bg-menu')`))) { await clickText('header button', '배경'); await sleep(300); } };
    const closeMenu = async () => { await js(`document.querySelector('.react-flow__pane').dispatchEvent(new MouseEvent('mousedown',{bubbles:true,view:window})); 0`); await sleep(200); };
    const bgRect = () => js(`(()=>{const e=document.querySelector('.react-flow__node-bgimage');if(!e)return null;const b=e.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,sel:e.classList.contains('selected'),locked:e.classList.contains('is-locked'),z:e.style.zIndex,op:getComputedStyle(e.querySelector('img')).opacity,pe:getComputedStyle(e).pointerEvents}})()`);
    try {
      await sleep(3000);
      await js(`window.confirm = () => true; window.addEventListener('error', (e) => console.error('STACK ' + (e.error && e.error.stack || e.message).slice(0, 600))); 0`);
      // 1) 넣기
      await openMenu();
      check('배경 메뉴: 아직 없음 → 이미지 넣기', await js(`document.querySelector('.bg-menu').innerText.includes('이미지 넣기')`));
      await clickText('.bg-menu button', '이미지 넣기'); await sleep(1200);
      let r = await bgRect();
      check('배경 노드: 선택 중에도 장비 아래(z -10), 잠금 아님, 불투명도 0.6', r && r.z === '-10' && r.sel && !r.locked && r.op === '0.6', JSON.stringify(r));
      let devs = await js(`(()=>{const bs=[...document.querySelectorAll('.react-flow__node-device')].map(n=>n.getBoundingClientRect());return {x0:Math.min(...bs.map(b=>b.x)),y0:Math.min(...bs.map(b=>b.y)),x1:Math.max(...bs.map(b=>b.right)),y1:Math.max(...bs.map(b=>b.bottom))}})()`);
      check('처음 넣으면 장비 범위를 덮음 (비율 유지 3:2)', r.x <= devs.x0 && r.y <= devs.y0 && r.x + r.w >= devs.x1 && r.y + r.h >= devs.y1 && Math.abs(r.w / r.h - 1.5) < 0.02, JSON.stringify([r, devs]));
      // 2) 옮기기·크기
      const spot = await js(`(()=>{const b=document.querySelector('.react-flow__node-bgimage').getBoundingClientRect();for(let y=b.y+40;y<b.bottom-10;y+=20)for(let x=b.x+40;x<b.right-10;x+=20){const el=document.elementFromPoint(x,y);if(el&&el.closest('.react-flow__node-bgimage'))return {x,y}}return null})()`);
      await drag(spot, { x: spot.x + 120, y: spot.y + 60 });
      const r2 = await bgRect();
      check('끌어 옮기기', Math.abs(r2.x - r.x - 120) < 15 && Math.abs(r2.y - r.y - 60) < 15, JSON.stringify(r2));
      await js(`document.querySelector('.react-flow__controls-fitview')?.click(); 0`); await sleep(800);
      const r2b = await bgRect();
      const hd = await js(`(()=>{const e=document.querySelector('.react-flow__node-bgimage .react-flow__resize-control.top.right');if(!e)return null;const b=e.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()`);
      if (hd) await drag(hd, { x: hd.x - 150, y: hd.y + 100 });
      const r3 = await bgRect();
      check('모서리로 크기 (비율 유지)', !!hd && r3.w < r2b.w - 100 && Math.abs(r3.w / r3.h - 1.5) < 0.03, JSON.stringify(r3));
      // 3) 불투명도·흑백
      await openMenu();
      await js(`(()=>{const i=document.querySelector('.bg-menu input[type=range]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'35');i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}));return 1})()`); await sleep(200);
      await js(`[...document.querySelectorAll('.bg-menu label.check')].find(l=>l.innerText.includes('흑백')).querySelector('input').click(); 0`); await sleep(300);
      const img = await js(`(()=>{const i=document.querySelector('.react-flow__node-bgimage img');const c=getComputedStyle(i);return {op:c.opacity,f:c.filter}})()`);
      check('불투명도 35%, 흑백', img.op === '0.35' && /grayscale/.test(img.f), JSON.stringify(img));
      // 4) 장비에 맞추기
      await clickText('.bg-menu button', '장비에 맞추기'); await sleep(400);
      devs = await js(`(()=>{const bs=[...document.querySelectorAll('.react-flow__node-device')].map(n=>n.getBoundingClientRect());return {x0:Math.min(...bs.map(b=>b.x)),y0:Math.min(...bs.map(b=>b.y)),x1:Math.max(...bs.map(b=>b.right)),y1:Math.max(...bs.map(b=>b.bottom))}})()`);
      const r4 = await bgRect();
      check('장비에 맞추기', r4.x <= devs.x0 + 2 && r4.x + r4.w >= devs.x1 - 2 && r4.y <= devs.y0 + 2 && r4.y + r4.h >= devs.y1 - 2, JSON.stringify(r4));
      // 5) 잠금 → 클릭이 지나감
      await js(`[...document.querySelectorAll('.bg-menu label.check')].find(l=>l.innerText.includes('잠금')).querySelector('input').click(); 0`); await sleep(300);
      await closeMenu();
      const r5 = await bgRect();
      check('잠금: 선택 풀림, 클릭 통과(pointer-events none)', r5.locked && !r5.sel && r5.pe === 'none', JSON.stringify(r5));
      check('도구 막대 표시 "배경 🔒"', await js(`[...document.querySelectorAll('header button')].some(b=>b.innerText.includes('배경 🔒'))`));
      // 잠근 배경 위 빈 곳 더블클릭 → 장비 빠른 추가 (배경이 가로채지 않음)
      const empty = await js(`(()=>{const b=document.querySelector('.react-flow__node-bgimage').getBoundingClientRect();const devs=[...document.querySelectorAll('.react-flow__node-device')].map(n=>n.getBoundingClientRect());for(let y=b.y+10;y<b.bottom-10;y+=25)for(let x=b.x+10;x<b.right-10;x+=25){if(!devs.some(d=>x>d.x-20&&x<d.right+20&&y>d.y-20&&y<d.bottom+20)){const el=document.elementFromPoint(x,y);if(el&&el.closest('.react-flow__pane'))return {x,y}}}return null})()`);
      if (empty) { mouse('mouseDown', empty.x, empty.y, 1); mouse('mouseUp', empty.x, empty.y, 1); mouse('mouseDown', empty.x, empty.y, 2); mouse('mouseUp', empty.x, empty.y, 2); await sleep(500); }
      check('잠근 배경 위 더블클릭 → 장비 빠른 추가 창', !!empty && (await js(`!!document.querySelector('.quick')`)), JSON.stringify(empty));
      win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' }); await sleep(300);
      // 장비는 여전히 끌어 옮김
      const dv = await js(`(()=>{const h=document.querySelector('.react-flow__node-device .device__head').getBoundingClientRect();return {x:h.x+30,y:h.y+8}})()`);
      const before = await js(`document.querySelector('.react-flow__node-device').getBoundingClientRect().x`);
      await drag(dv, { x: dv.x + 80, y: dv.y });
      const after = await js(`document.querySelector('.react-flow__node-device').getBoundingClientRect().x`);
      check('잠근 배경 위에서 장비 끌기', Math.abs(after - before - 80) < 15, `${before}→${after}`);
      await shot('locked');
      // 6) 내보내기
      const svg = `${OUT}/out.svg`; saveQueue.push(svg);
      win.webContents.send('menu', 'exportSvg'); await sleep(2500);
      const sv = fs.existsSync(svg) ? fs.readFileSync(svg, 'utf8') : '';
      const iImg = sv.indexOf('<image'), iDev = sv.indexOf('분전반');
      check('SVG: 배경 그림(불투명도·흑백)이 장비보다 먼저(아래)', iImg > 0 && iImg < iDev && /opacity="0.35"/.test(sv) && sv.includes('wd-gray'), `${iImg} ${iDev}`);
      const png = `${OUT}/out.png`; saveQueue.push(png);
      win.webContents.send('menu', 'exportPng'); await sleep(3000);
      check('PNG 저장', fs.existsSync(png) && fs.statSync(png).size > 30000);
      // 7) 파일 저장 / 보관함
      const wdg = `${OUT}/bg.wdg`; saveQueue.push(wdg);
      win.webContents.send('menu', 'saveAs'); await sleep(1500);
      const doc = fs.existsSync(wdg) ? JSON.parse(fs.readFileSync(wdg, 'utf8')) : null;
      const pbg = doc?.pages?.[0]?.bg;
      check('.wdg에 페이지 배경 (floor.png, 잠금, 35%, 흑백)', pbg && pbg.name === 'floor.png' && pbg.locked && pbg.opacity === 0.35 && pbg.gray && pbg.image.startsWith('data:image/png'), pbg && JSON.stringify({ ...pbg, image: pbg.image.slice(0, 30) }));
      win.webContents.send('menu', 'save'); await sleep(1500);
      const lib = await js(`window.wiringApi.library.list().then(l=>l[0])`);
      const got = lib ? await js(`window.wiringApi.library.get(${JSON.stringify(lib.id)}).then(r=>JSON.parse(r.content).pages[0].bg?.image?.slice(0,15))`) : null;
      check('보관함 저장·불러오기 (배경 복원)', got === 'data:image/png;', got);
      // 8) 빼기 → 되돌리기
      await openMenu(); await clickText('.bg-menu button', '배경 빼기'); await sleep(400);
      check('배경 빼기', !(await bgRect()));
      win.webContents.send('menu', 'undo'); await sleep(700);
      check('Ctrl+Z로 배경 되살림', !!(await bgRect()));
      // 9) 다른 페이지는 배경 없음
      await js(`document.querySelector('.pagetab-add').click(); 0`); await sleep(600);
      check('새 페이지에는 배경 없음', !(await bgRect()));
    } catch (e) { check('스크립트 오류 없음', false, String(e.stack || e)); }
    check('콘솔 오류 없음', errs.length === 0, errs.join(' | '));
    fs.writeFileSync(`${OUT}/result.txt`, out.join('\n'));
    finished = true; app.exit(0);
  });
});
require(require('path').join(__dirname, '../../../electron/main.cjs'));
