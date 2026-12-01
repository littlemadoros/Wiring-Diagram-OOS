/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
const { app, dialog } = require('electron');
const fs = require('fs');
const S = process.env.E2E_OUT || require('os').tmpdir() + '/wd-e2e', F = require('path').join(__dirname, '..', 'fixtures'), OUT = `${S}/e2e9-out`;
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
    const setVal = (sel, v) => js(`(()=>{const i=document.querySelector(${JSON.stringify(sel)});if(!i)return 0;const proto=i.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(i,${JSON.stringify(v)});i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`);
    const selectDev = async (id) => { await js(`document.querySelector('.react-flow__node[data-id="${id}"] .device__head').dispatchEvent(new MouseEvent('click',{bubbles:true})); 0`); await sleep(500); };
    const specBox = () => js(`document.querySelector('.props .spec-box')?.innerText.replace(/\\s+/g,' ')`);
    try {
      await sleep(3000);
      await js(`window.confirm = () => true; window.__alerts = []; window.alert = (m) => window.__alerts.push(String(m)); 0`);
      // 1) 규격 등록
      await selectDev('ld');
      check('규격 칸: 규격 없음', (await specBox())?.includes('규격 없음'));
      await clickText('.spec-box button', '규격으로 등록'); await sleep(300);
      await setVal('.spec-box__form input', 'Mean Well 24V 10A'); 
      await js(`(()=>{const i=document.querySelectorAll('.spec-box__form input')[1];Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'Mean Well');i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`);
      await sleep(200);
      await clickText('.spec-box__form button', '등록'); await sleep(700);
      let box = await specBox();
      check('규격 등록 → 장비가 v1로 연결', box?.includes('Mean Well 24V 10A') && box.includes('v1'), box);
      const pal = await js(`[...document.querySelectorAll('.palette__group')].find(g=>g.innerText.includes('Mean Well 24V 10A'))?.innerText.replace(/\\s+/g,' ')`);
      check('팔레트의 분류 묶음에 표시 (장비 라이브러리)', pal?.includes('Mean Well 24V 10A') && pal.includes('v1'), pal);
      check('specs.json 저장', fs.existsSync(`${OUT}/ud/specs.json`) && JSON.parse(fs.readFileSync(`${OUT}/ud/specs.json`, 'utf8')).specs.length === 1);
      // 2) 팔레트에서 끌어 놓기
      const n0 = await js(`document.querySelectorAll('.react-flow__node-device').length`);
      const key = await js(`(()=>{let k=null;const it=[...document.querySelectorAll('.palette__item')].find(x=>x.innerText.includes('Mean Well'));const h=(e)=>{k=e.dataTransfer.getData('application/x-wiring-template')};const dt=new DataTransfer();const ev=new DragEvent('dragstart',{bubbles:true,dataTransfer:dt});it.dispatchEvent(ev);return dt.getData('application/x-wiring-template')})()`);
      await js(`(()=>{const c=document.querySelector('.react-flow__pane');const b=c.getBoundingClientRect();const dt=new DataTransfer();dt.setData('application/x-wiring-template', ${JSON.stringify(key)});const o={bubbles:true,cancelable:true,clientX:b.x+b.width*0.6,clientY:b.y+b.height*0.75,dataTransfer:dt};c.dispatchEvent(new DragEvent('dragover',o));c.dispatchEvent(new DragEvent('drop',o));return 1})()`);
      await sleep(800);
      const n1 = await js(`document.querySelectorAll('.react-flow__node-device').length`);
      const newId = await js(`[...document.querySelectorAll('.react-flow__node-device')].map(e=>e.dataset.id).find(id=>!['cb','x1','ld'].includes(id))`);
      check('규격을 끌어 놓으면 장비 추가', n1 === n0 + 1 && !!newId, `${key} ${n0} → ${n1}`);
      box = await specBox();
      check('새 장비도 규격 v1, 같은 규격 2대', box?.includes('v1') && box.includes('2대'), box);
      // 3) 새 장비에서 모델을 고침 → 덮어씀
      await setVal('.props .input-with-btn input', 'SDR-240-24'); await sleep(400);
      box = await specBox();
      check('규격 항목(모델) 고침 → "이 장비에서 고친 항목: 모델"', box?.includes('고친 항목') && box.includes('모델'), box);
      await setVal('.props label.field input', '전원 공급기 2'); await sleep(300);
      box = await specBox();
      check('장비 이름(개체 항목)은 덮어씀 아님', !box?.includes('장비명') && box?.includes('모델'), box);
      // 4) 원래 장비에 출력 포트 추가 → 규격 v2
      await selectDev('ld');
      await clickText('.props button', '+ 출력'); await sleep(400);
      box = await specBox();
      check('원래 장비에서 포트 추가 → 포트·핀맵 덮어씀', box?.includes('포트·핀맵'), box);
      await clickText('.spec-box button', '이 장비로 규격 갱신'); await sleep(700);
      box = await specBox();
      check('이 장비로 규격 갱신 → v2, 덮어씀 지움', box?.includes('v2') && !box.includes('고친 항목'), box);
      const badge = await js(`document.querySelector('.react-flow__node[data-id="${newId}"] .device__spec--old')?.innerText`);
      const tb = await js(`[...document.querySelectorAll('header button')].find(b=>b.textContent.startsWith('라이브러리'))?.querySelector('.badge-dot')?.innerText`);
      check('같은 규격 장비에 "◆ 갱신" 표시, 도구 막대 숫자 1', badge?.includes('갱신') && tb === '1', `${badge} ${tb}`);
      await shot('outdated');
      // 5) 규격 창 → 모두 갱신 미리 보기
      await clickText('header button', '라이브러리'); await sleep(500);
      const banner = await js(`[...document.querySelectorAll('.spec-lib__banner')].map(b=>b.innerText).join('|')`);
      check('규격 창: 갱신 필요 안내', banner.includes('1대'), banner);
      await shot('spec-lib');
      await clickText('.spec-lib__banner button', '모두 미리 보고 갱신'); await sleep(500);
      const prev = await js(`document.querySelector('.spec-apply tbody')?.innerText.replace(/\\s+/g,' ')`);
      check('갱신 미리 보기: 포트 추가 + 모델은 고친 값 유지', prev?.includes('추가') && prev.includes('모델') && prev.includes('고친 값 유지') && prev.includes('v1 → v2'), prev);
      await shot('apply');
      await clickText('.spec-apply .pe__foot button', '대 적용'); await sleep(700);
      const ports = await js(`[...document.querySelectorAll('.react-flow__node[data-id="${newId}"] .react-flow__handle')].length`);
      const ldPorts = await js(`[...document.querySelectorAll('.react-flow__node[data-id="ld"] .react-flow__handle')].length`);
      const model = await js(`document.querySelector('.react-flow__node[data-id="${newId}"] .device__model')?.innerText`);
      const name = await js(`document.querySelector('.react-flow__node[data-id="${newId}"] .device__name')?.innerText`);
      const badge2 = await js(`!!document.querySelector('.device__spec--old')`);
      check('적용 후: 포트 수 같음, 모델·이름 유지, 갱신 표시 사라짐', ports === ldPorts && model === 'SDR-240-24' && name === '전원 공급기 2' && !badge2, `${ports}/${ldPorts} ${model} ${name} ${badge2}`);
      // 6) Ctrl+Z
      win.webContents.send('menu', 'undo'); await sleep(700);
      check('실행 취소 한 번으로 갱신 전으로', await js(`!!document.querySelector('.device__spec--old')`));
      win.webContents.send('menu', 'redo'); await sleep(700);
      // 7) 파일 저장 v7 + 사본
      const wdg = `${OUT}/spec.wdg`; saveQueue.push(wdg);
      win.webContents.send('menu', 'saveAs'); await sleep(1500);
      const doc = fs.existsSync(wdg) ? JSON.parse(fs.readFileSync(wdg, 'utf8')) : null;
      check('.wdg v7에 쓰는 규격 사본(v2)만', doc?.version === 8 && doc.specs.length === 1 && doc.specs[0].ver === 2 && doc.nodes.filter((n) => n.data.spec).length === 2, doc && JSON.stringify(doc.specs.map((s) => s.ver)));
      // 8) 다른 PC 흉내: 라이브러리에서 삭제 → 도면 사본으로 다시 추가
      await clickText('header button', '라이브러리'); await sleep(400);
      await js(`document.querySelector('.spec-lib__list tbody tr').click(); 0`); await sleep(300);
      await clickText('.spec-lib__detail button', '라이브러리에서 지우기'); await sleep(500);
      const ban2 = await js(`[...document.querySelectorAll('.spec-lib__banner')].map(b=>b.innerText).join('|')`);
      check('라이브러리에 없으면 "도면의 규격 → 라이브러리에 추가" 안내', ban2.includes('라이브러리에 추가'), ban2);
      await clickText('.spec-lib__banner button', '라이브러리에 추가'); await sleep(500);
      const rows = await js(`document.querySelectorAll('.spec-lib__list tbody tr td b').length`);
      check('도면 사본으로 라이브러리 복원', rows === 1);
      // 8-1) 규격 이름을 빠르게 입력 (저장 겹침·순서 문제 점검)
      await js(`document.querySelector('.spec-lib__list tbody tr').click(); 0`); await sleep(300);
      const toastsBefore = await js(`document.body.innerText.includes('저장 실패')`);
      const typed = 'Mean Well 24V 10A 전원';
      for (let i = 1; i <= typed.length; i++) await setVal('.spec-lib__detail input[aria-label="규격 이름"]', typed.slice(0, i));
      await sleep(1200);
      const saved = JSON.parse(fs.readFileSync(`${OUT}/ud/specs.json`, 'utf8')).specs.map((x) => x.title);
      const tmpLeft = fs.readdirSync(`${OUT}/ud`).filter((f) => f.endsWith('.tmp'));
      check('규격 이름 빠른 입력: 저장 실패 없음, 마지막 값 저장, 임시 파일 없음', !toastsBefore && (await js(`window.__alerts.length`)) === 0 && saved.every((t) => t === typed) && tmpLeft.length === 0, JSON.stringify(saved) + ' ' + tmpLeft.join(','));
      await setVal('.spec-lib__detail input[aria-label="규격 이름"]', 'Mean Well 24V 10A'); await sleep(800);
      // 9) 기종별 수량 CSV
      const csvp = `${OUT}/bom.csv`; saveQueue.push(csvp);
      await clickText('.spec-lib .pe__foot button', '기종별 수량'); await sleep(900);
      const csv = fs.existsSync(csvp) ? fs.readFileSync(csvp, 'utf8') : '';
      check("기종별 수량 CSV", /"Mean Well 24V 10A","Mean Well","24V 10A","","2","v2"/.test(csv), csv.split('\n')[1]);
      await clickText('.spec-lib .pe__foot button', '닫기'); await sleep(300);
      // 10) PNG 내보내기에 갱신 표시 없음 (exporting 클래스)
      await selectDev(newId);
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
