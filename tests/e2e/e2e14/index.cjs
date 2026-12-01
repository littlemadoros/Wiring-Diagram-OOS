/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
const { app, dialog } = require('electron');
const fs = require('fs');
const S = process.env.E2E_OUT || require('os').tmpdir() + '/wd-e2e', F = require('path').join(__dirname, '..', 'fixtures'), OUT = `${S}/e2e14-out`;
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
    const mouse = (type, x, y) => win.webContents.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1 });
    const fit = async () => { await js(`document.querySelector('.react-flow__controls-fitview')?.click(); 0`); await sleep(700); };
    const sizes = () => js(`Object.fromEntries([...document.querySelectorAll('.react-flow__node-device')].map(n=>{const b=n.getBoundingClientRect();return [n.dataset.id,{w:Math.round(b.width),h:Math.round(b.height),chip:!!n.querySelector('.device-chip'),x:Math.round(b.x),y:Math.round(b.y)}]}))`);
    const selectIds = async (ids) => { await js(`(()=>{document.querySelector('.react-flow__pane').click();return 1})()`); await sleep(200); for (const [i, id] of ids.entries()) { await js(`(()=>{const n=document.querySelector('.react-flow__node[data-id="${id}"]');const h=n.querySelector('.device__head, .device-chip__body');const b=h.getBoundingClientRect();return 1})()`); const p = await js(`(()=>{const h=document.querySelector('.react-flow__node[data-id="${id}"]').querySelector('.device__head, .device-chip__body');const b=h.getBoundingClientRect();return {x:b.x+12,y:b.y+b.height/2}})()`); if (i) win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Shift' }); mouse('mouseDown', p.x, p.y); mouse('mouseUp', p.x, p.y); if (i) win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Shift' }); await sleep(250); } };
    try {
      await sleep(3000);
      await fit();
      const full = await sizes();
      // 1) 페이지 전체 아이콘 보기
      await js(`document.querySelector('.view-seg button[data-view="icon"]').click(); 0`); await sleep(600);
      const ic = await sizes();
      const ids = Object.keys(ic);
      check('장비 표시 "아이콘": 모두 칩, 높이 40 이하, 폭 170 이하', ids.length === 8 && ids.every((k) => ic[k].chip && ic[k].h <= 40 && ic[k].w <= 170), JSON.stringify(ic).slice(0, 200));
      const edgesVisible = await js(`[...document.querySelectorAll('.react-flow__edge-path')].filter(p=>p.getTotalLength()>5).length`);
      check('아이콘 보기에서도 케이블이 칩으로 이어져 그려짐', edgesVisible >= 9, edgesVisible);
      await shot('icon');
      // 2) 칩 하나 선택 → 펼침, 해제 → 다시 칩
      await selectIds(['spl']);
      const s1 = (await sizes()).spl;
      check('칩을 선택하면 포트 펼침', !s1.chip && s1.h > 80, JSON.stringify(s1));
      await js(`document.querySelector('.react-flow__pane').click(); 0`); await sleep(400);
      check('선택 해제하면 다시 칩', (await sizes()).spl.chip);
      // 3) 케이블 끄는 중 칩 위에 올리면 펼쳐져 포트에 연결
      await js(`document.querySelector('.view-seg button[data-view="full"]').click(); 0`); await sleep(400);
      await selectIds(['dd']); await js(`document.querySelector('.arrange-bar') ? 0 : 0`);
      // dd(딜러 모니터)만 아이콘, 나머지 전체
      await js(`document.querySelector('.react-flow__pane').click(); 0`); await sleep(200);
      await selectIds(['rm2']);
      await js(`document.querySelector('.view-seg button[data-view="icon"]').click(); 0`); await sleep(300);
      await js(`document.querySelector('.react-flow__pane').click(); 0`); await sleep(400);
      const others = await sizes();
      check('선택한 장비만 아이콘 (결과 표시기 B)', others.rm2.chip && !others.spl.chip, JSON.stringify([others.rm2, others.spl]));
      const src = await js(`(()=>{const h=document.querySelector('.react-flow__node[data-id="sw1"] .react-flow__handle[data-handleid="in-lan-5"]').getBoundingClientRect();return {x:h.x+h.width/2,y:h.y+h.height/2}})()`);
      const chip = await js(`(()=>{const b=document.querySelector('.react-flow__node[data-id="rm2"] .device-chip__body').getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()`);
      mouse('mouseDown', src.x, src.y);
      for (let i = 1; i <= 15; i++) { mouse('mouseMove', src.x + ((chip.x - src.x) * i) / 15, src.y + ((chip.y - src.y) * i) / 15); await sleep(25); }
      await sleep(400);
      const expanded = await js(`!document.querySelector('.react-flow__node[data-id="rm2"] .device-chip')`);
      const tgt = await js(`(()=>{const h=document.querySelector('.react-flow__node[data-id="rm2"] .react-flow__handle[data-handleid="io-lan"]');if(!h)return null;const b=h.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()`);
      if (tgt) { for (let i = 1; i <= 8; i++) { mouse('mouseMove', chip.x + ((tgt.x - chip.x) * i) / 8, chip.y + ((tgt.y - chip.y) * i) / 8); await sleep(25); } }
      mouse('mouseUp', tgt?.x ?? chip.x, tgt?.y ?? chip.y); await sleep(600);
      const hasEdge = await js(`[...document.querySelectorAll('.react-flow__edge')].some(e=>e.getAttribute('data-testid')?.includes('spl') || true) && document.querySelectorAll('.react-flow__edge').length`);
      check('케이블을 끌어 칩 위에 올리면 펼쳐지고 포트에 연결됨', expanded && !!tgt && hasEdge === 10, `${expanded} ${!!tgt} edges=${hasEdge}`);
      // 4) 간단 보기: 쓰는 포트만
      await js(`document.querySelector('.react-flow__pane').click(); 0`); await sleep(300);
      await js(`document.querySelector('.view-seg button[data-view="compact"]').click(); 0`); await sleep(500);
      const tpcRows = await js(`document.querySelectorAll('.react-flow__node[data-id="tpc"] .port span').length`);
      const more = await js(`document.querySelector('.react-flow__node[data-id="tpc"] .device__more')?.innerText`);
      check('간단 보기: 테이블 게임 PC는 쓰는 포트만 + "안 쓰는 포트 N"', tpcRows === 4 && /안 쓰는 포트 3/.test(more ?? ''), `${tpcRows} ${more}`);
      await shot('compact');
      // 5) 배치 도구: 3대 선택 → 위쪽 반원
      await js(`document.querySelector('.view-seg button[data-view="icon"]').click(); 0`); await sleep(500);
      await selectIds(['rm1', 'rm2', 'lim']);
      check('여러 대 선택 → 배치 도구 표시', await js(`!!document.querySelector('.arrange-bar') && document.querySelector('.arrange-bar__count').innerText==='3대'`));
      const before = await js(`Object.fromEntries(['rm1','rm2','lim'].map(id=>[id,document.querySelector('.react-flow__node[data-id="'+id+'"]').style.transform]))`);
      await js(`document.querySelector('.arrange-bar button[data-act="arc-top"]').click(); 0`); await sleep(500);
      const pos = await js(`Object.fromEntries(['rm1','rm2','lim'].map(id=>{const t=document.querySelector('.react-flow__node[data-id="'+id+'"]').style.transform.match(/translate\\(([-\\d.]+)px, ?([-\\d.]+)px\\)/);return [id,{x:+t[1],y:+t[2]}]}))`);
      const arr = Object.values(pos).sort((a, b) => a.x - b.x);
      check('위쪽 반원: 가운데가 가장 위', arr[1].y < arr[0].y && arr[1].y < arr[2].y && Math.abs(arr[0].y - arr[2].y) <= 10, JSON.stringify(pos));
      await js(`document.querySelector('.arrange-bar button[data-act="top"]').click(); 0`); await sleep(400);
      const ys = await js(`['rm1','rm2','lim'].map(id=>document.querySelector('.react-flow__node[data-id="'+id+'"]').getBoundingClientRect().y)`);
      check('위 맞춤', Math.max(...ys) - Math.min(...ys) < 2, JSON.stringify(ys));
      win.webContents.send('menu', 'undo'); await sleep(500);
      const ys2 = await js(`['rm1','rm2','lim'].map(id=>document.querySelector('.react-flow__node[data-id="'+id+'"]').getBoundingClientRect().y)`);
      check('Ctrl+Z로 맞춤 되돌리기', Math.max(...ys2) - Math.min(...ys2) > 5, JSON.stringify(ys2));
      // 6) 저장: 표시 크기 유지
      const wdg = `${OUT}/view.wdg`; saveQueue.push(wdg);
      win.webContents.send('menu', 'saveAs'); await sleep(1500);
      const doc = JSON.parse(fs.readFileSync(wdg, 'utf8'));
      check('.wdg에 장비 표시 크기 저장', doc.nodes.filter((n) => n.data.view === 'icon').length >= 8, doc.nodes.map((n) => n.data.view ?? '-').join(','));
      // 7) PNG에도 아이콘 그대로
      await js(`document.querySelector('.react-flow__pane').click(); 0`);
      const png = `${OUT}/out.png`; saveQueue.push(png);
      win.webContents.send('menu', 'exportPng'); await sleep(2500);
      check('PNG 저장', fs.existsSync(png));
      await shot('final');
    } catch (e) { check('스크립트 오류 없음', false, String(e.stack || e)); }
    check('콘솔 오류 없음', errs.length === 0, errs.join(' | '));
    fs.writeFileSync(`${OUT}/result.txt`, out.join('\n'));
    finished = true; app.exit(0);
  });
});
require(require('path').join(__dirname, '../../../electron/main.cjs'));
