/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
const { app, dialog } = require('electron');
const fs = require('fs');
const S = process.env.E2E_OUT || require('os').tmpdir() + '/wd-e2e', F = require('path').join(__dirname, '..', 'fixtures'), OUT = `${S}/e2e11-out`;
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
    const clickText = (sel, text) => js(`(()=>{const b=[...document.querySelectorAll(${JSON.stringify(sel)})].find(b=>b.textContent.includes(${JSON.stringify(text)}));if(!b)return false;b.click();return true})()`);
    const setInput = (sel, v, idx = 0) => js(`(()=>{const i=document.querySelectorAll(${JSON.stringify(sel)})[${idx}];if(!i)return 0;const proto=i.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:i.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(i,${JSON.stringify(v)});i.dispatchEvent(new Event(i.tagName==='SELECT'?'change':'input',{bubbles:true}));i.dispatchEvent(new Event('blur',{bubbles:true}));return 1})()`);
    const drop = async (label, fx, fy) => {
      await js(`(()=>{const it=[...document.querySelectorAll('.palette__item')].find(x=>x.querySelector('b')?.innerText===${JSON.stringify(label)});if(!it)return 0;const dt=new DataTransfer();it.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:dt}));const k=dt.getData('application/x-wiring-template');const c=document.querySelector('.react-flow__pane');const b=c.getBoundingClientRect();const d2=new DataTransfer();d2.setData('application/x-wiring-template',k);const o={bubbles:true,cancelable:true,clientX:b.x+b.width*${fx},clientY:b.y+b.height*${fy},dataTransfer:d2};c.dispatchEvent(new DragEvent('dragover',o));c.dispatchEvent(new DragEvent('drop',o));return 1})()`);
      await sleep(600);
    };
    const devCount = () => js(`document.querySelectorAll('.react-flow__node-device').length`);
    try {
      await sleep(3000);
      await js(`window.confirm = () => true; window.__alerts=[]; window.alert=(m)=>window.__alerts.push(m); 0`);
      // 1) 팔레트
      const groups = await js(`[...document.querySelectorAll('.palette__group')].map(g=>[g.querySelector('h3').innerText, g.querySelectorAll('.palette__item').length])`);
      const g = Object.fromEntries(groups);
      check('팔레트에 센서·RFID 묶음', g['센서'] >= 8 && g['RFID'] >= 8, JSON.stringify(groups));
      // 2) 새 도면에 RFID 리더·안테나 놓고 RF 케이블 연결
      win.webContents.send('menu', 'new'); await sleep(800);
      const n0 = await devCount();
      await drop('UHF RFID 리더', 0.3, 0.4);
      await drop('UHF RFID 안테나', 0.7, 0.3);
      const n1 = await devCount();
      check('RFID 리더·안테나 놓기', n1 === n0 + 2, `${n0}→${n1}`);
      const hs = await js(`(()=>{const r={};document.querySelectorAll('.react-flow__node-device').forEach(n=>{n.querySelectorAll('.react-flow__handle').forEach(h=>{const b=h.getBoundingClientRect();r[n.querySelector('.device__name')?.innerText+'|'+h.dataset.handleid]={x:b.x+b.width/2,y:b.y+b.height/2}})});return r})()`);
      const a = hs['UHF RFID 리더|out-ant-1'], b = hs['UHF RFID 안테나|in-rf'];
      if (a && b) await drag(a, b);
      const e = await js(`document.querySelectorAll('.react-flow__edge').length`);
      await js(`document.querySelector('.react-flow__edge')?.dispatchEvent(new MouseEvent('click',{bubbles:true})); 0`);
      await clickText('.tabs button', '케이블'); await sleep(400);
      const row = await js(`[...document.querySelectorAll('.cables table tbody tr')].map(r=>r.innerText.replace(/\\s+/g,' ')).join(' | ')`);
      check('리더 ANT 1 → 안테나 RF IN 연결 (RF 동축, 케이블 끝 RP-TNC / N-type)', !!a && !!b && e >= 1 && /RF/.test(row) && /ANT 1 · RP-TNC/.test(row) && /RF IN · N-type/.test(row), row.slice(0, 160));
      await shot('rfid');
      // 3) 장비 등록 창
      await clickText('.palette__actions button', '+ 등록'); await sleep(500);
      check('장비 등록 창 열림', await js(`!!document.querySelector('.eq')`));
      check('이름 없으면 저장 못함', await js(`[...document.querySelectorAll('.eq .pe__foot button')].find(b=>b.innerText.includes('라이브러리에 저장')).disabled`));
      await setInput('.eq__grid input', '슬롯 카드 리더', 0);
      await setInput('.eq__grid input', 'CR-200', 1);
      await setInput('.eq__grid input', '센서', 2);
      for (const p of ['DC 24V 입력', 'RS-485', '접점 입력 ×4', 'LAN']) await clickText('.eq__presets button', p);
      await sleep(300);
      // DC 전류 입력 (여섯 번째 열 = 전류)
      await js(`(()=>{const rows=[...document.querySelectorAll('.eq__ports tbody tr')];const r=rows[0];const i=r.querySelectorAll('td')[6].querySelector('input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'0.15');i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('blur',{bubbles:true}));return 1})()`);
      await sleep(300);
      const pv = await js(`document.querySelectorAll('.eq__pv-body li').length`);
      check('포트 표 → 미리 보기 7개 (DC·RS-485·DI 1~4·LAN)', pv === 7, pv);
      await setInput('.eq__side label.field input', 'TheFineSoft');
      await shot('register');
      const before = await devCount();
      await clickText('.eq .pe__foot button', '라이브러리에 저장'); await sleep(800);
      const specs = JSON.parse(fs.readFileSync(`${OUT}/ud/specs.json`, 'utf8')).specs;
      const t = specs[0];
      check('장비 라이브러리에 저장 (분류 센서, 포트 7, DC 24V 0.15A, 제조사·기종 코드)', specs.length === 1 && t.data.category === '센서' && t.data.ports.length === 7 && t.data.ports[0].elec?.amps === 0.15 && t.data.ports[0].elec?.volts === 24 && t.maker === 'TheFineSoft' && t.info?.code === 'THEFINESOFT-CR200', t && JSON.stringify({ c: t.data.category, n: t.data.ports.length, m: t.maker, code: t.info?.code }));
      check('예전 템플릿 파일은 쓰지 않음', !fs.existsSync(`${OUT}/ud/templates.json`) || (JSON.parse(fs.readFileSync(`${OUT}/ud/templates.json`, 'utf8')).templates ?? []).length === 0);
      const pal = await js(`[...document.querySelectorAll('.palette__group')].map(g=>g.innerText.replace(/\\s+/g,' ')).join(' | ')`);
      check('팔레트 "센서" 묶음에 표시 (v1)', /센서 .*슬롯 카드 리더 CR-200.*7포트 · CR-200.*v1/.test(pal), pal.slice(0, 300));
      check('저장 후 도면에 놓임 (규격 연결)', (await devCount()) === before + 1);
      // 4) 고치기 → 포트가 바뀌면 새 버전
      await js(`[...document.querySelectorAll('.palette__item')].find(x=>x.innerText.includes('슬롯 카드 리더') && x.querySelector('.palette__edit')).querySelector('.palette__edit').click(); 0`); await sleep(500);
      check('✎ → 고치기 창에 기존 값·제조사', (await js(`document.querySelector('.eq h2').innerText`)) === '장비 고치기' && (await js(`document.querySelector('.eq__grid input').value`)) === '슬롯 카드 리더' && (await js(`document.querySelector('.eq__side input[aria-label="제조사"]').value`)) === 'TheFineSoft');
      await setInput('.eq__grid input', '슬롯 카드 리더 V2', 0);
      await js(`(()=>{const rows=[...document.querySelectorAll('.eq__ports tbody tr')];rows[rows.length-1].querySelector('button[title="삭제"]').click();return 1})()`); await sleep(200);
      await clickText('.eq .pe__foot button', '수정 저장'); await sleep(600);
      const specs2 = JSON.parse(fs.readFileSync(`${OUT}/ud/specs.json`, 'utf8')).specs.sort((a, b) => b.ver - a.ver);
      check('수정 저장: 같은 기종 v2, 이름 바뀜, LAN 삭제, 포트 id 유지', new Set(specs2.map((x) => x.id)).size === 1 && specs2[0].ver === 2 && specs2[0].name === '슬롯 카드 리더 V2' && specs2[0].data.ports.length === 6 && specs2[0].data.ports[0].id === t.data.ports[0].id, JSON.stringify(specs2.map((x) => [x.ver, x.name, x.data.ports.length])));
      const badge = await js(`!!document.querySelector('.device__spec--old')`);
      check('놓은 장비에 "갱신" 표시', badge);
      // 5) 선택한 장비로 새 장비 등록
      await js(`(()=>{const n=[...document.querySelectorAll('.react-flow__node-device')].find(n=>n.querySelector('.device__name')?.innerText==='UHF RFID 리더');n.querySelector('.device__head').dispatchEvent(new MouseEvent('click',{bubbles:true}));return 1})()`); await sleep(500);
      await clickText('.props button', '이 장비로 새 장비 등록'); await sleep(500);
      const rows5 = await js(`document.querySelectorAll('.eq__ports tbody tr').length`);
      check('"이 장비로 새 장비 등록" → 리더 포트 11개로 시작', rows5 === 11 && (await js(`document.querySelector('.eq__grid input').value`)) === 'UHF RFID 리더', rows5);
      // 6) 이름 겹침
      await js(`(()=>{const rows=[...document.querySelectorAll('.eq__ports tbody tr')];const i=rows[1].querySelectorAll('td')[1].querySelector('input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'ANT 1');i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`); await sleep(300);
      const err = await js(`document.querySelector('.eq__err')?.innerText`);
      check('같은 이름 포트 → 오류·저장 막음', /ANT 1/.test(err ?? '') && (await js(`[...document.querySelectorAll('.eq .pe__foot button')].find(b=>b.innerText.includes('저장')).disabled`)), err);
      await clickText('.eq .pe__foot button', '취소'); await sleep(300);
      // 7) 메뉴로 열기
      win.webContents.send('menu', 'registerDevice'); await sleep(400);
      check('파일 메뉴 "장비 등록..."으로 열기', await js(`!!document.querySelector('.eq') && document.querySelector('.eq h2').innerText==='장비 등록'`));
      await js(`document.querySelector('.eq .icon-btn[aria-label="닫기"]').click(); 0`);
      check('알림창(오류) 없음', (await js('window.__alerts.length')) === 0);
    } catch (e) { check('스크립트 오류 없음', false, String(e.stack || e)); }
    check('콘솔 오류 없음', errs.length === 0, errs.join(' | '));
    fs.writeFileSync(`${OUT}/result.txt`, out.join('\n'));
    finished = true; app.exit(0);
  });
});
require(require('path').join(__dirname, '../../../electron/main.cjs'));
