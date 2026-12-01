/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
// 장비 라이브러리 창 (v1.25): 필터·검색, 단종 + 대체 기종 → 도면 알림·한 번에 바꾸기, 일괄 수정, 분류·크기 새 버전, CSV 내보내기·가져오기, 구매 정보 뺀 묶음
const { app, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const S = process.env.E2E_OUT || require('os').tmpdir() + '/wd-e2e', OUT = `${S}/e2e26-out`, UD = `${OUT}/ud`;
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(UD, { recursive: true });
app.setPath('userData', UD);
const P = (id, name, dir, signal) => ({ id, name, dir, signal });
const spec = (id, title, model, category, code, ports) => ({ id, ver: 1, title, name: title, maker: 'Angel', updatedAt: '2026-11-27T00:00:00.000Z', data: { model, category, ports }, info: { code } });
const shoePorts = [P('h', 'HDMI OUT', 'out', 'HDMI'), P('l', 'LAN', 'io', 'LAN')];
const A = spec('s-a', '엔젤 슈 BAC-01', 'BAC-01', '카지노', 'ANGEL-BAC01', shoePorts);
const B = spec('s-b', '엔젤 슈 BAC-02', 'BAC-02', '카지노', 'ANGEL-BAC02', shoePorts.map((p) => ({ ...p, id: `${p.id}2` })));
const C = { ...spec('s-c', '리더 R1', 'R1', '센서', 'R1', [P('u', 'USB', 'io', 'USB')]), maker: undefined };
fs.writeFileSync(`${UD}/specs.json`, JSON.stringify({ kind: 'wiring-diagram-specs', version: 1, specs: [A, B, C] }));
// 도면: BAC-01 장비 → 모니터 (HDMI 케이블)
const DOC = `${OUT}/lib-test.wdg`;
fs.writeFileSync(DOC, JSON.stringify({
  version: 8, title: '라이브러리 시험', meta: { drawingNo: '', revision: 'A', site: '', author: '', paper: 'A3' },
  pages: [{ id: 'p1', name: '1페이지' }], racks: [], zones: [], notes: [], scenes: [], specs: [A],
  nodes: [
    { id: 'n1', type: 'device', position: { x: 100, y: 100 }, data: { name: '1번 슈', model: 'BAC-01', location: '', category: '카지노', ports: shoePorts, pageId: 'p1', spec: { id: 's-a', ver: 1 } } },
    { id: 'n2', type: 'device', position: { x: 500, y: 100 }, data: { name: '모니터', model: 'M', location: '', category: '디스플레이', ports: [P('in', 'HDMI IN', 'in', 'HDMI')], pageId: 'p1' } },
  ],
  edges: [{ id: 'e1', source: 'n1', sourceHandle: 'h', target: 'n2', targetHandle: 'in', data: { cableNo: 'C-001', signal: 'HDMI', cableType: 'HDMI 2.0', connectorA: 'HDMI-A', connectorB: 'HDMI-A', lengthM: 2, note: '' } }],
}));
process.argv.push(DOC);
dialog.showMessageBox = async () => ({ response: 1 });
const saveQueue = [], openQueue = [];
dialog.showSaveDialog = async () => { const p = saveQueue.shift(); return p ? { canceled: false, filePath: p } : { canceled: true }; };
dialog.showOpenDialog = async () => { const p = openQueue.shift(); return p ? { canceled: false, filePaths: [p] } : { canceled: true, filePaths: [] }; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = []; const errs = [];
const check = (n, ok, d = '') => out.push(`${ok ? 'PASS' : 'FAIL'} ${n}${d ? ' — ' + String(d).replace(/\n/g, ' ') : ''}`);
const lib = () => { try { return JSON.parse(fs.readFileSync(`${UD}/specs.json`, 'utf8')).specs; } catch { return []; } };
const top = (id) => lib().filter((x) => x.id === id).sort((a, b) => b.ver - a.ver)[0];
let started = false, finished = false;
app.on('before-quit', (e) => { if (!finished) e.preventDefault(); });
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  win.setSize(1800, 1100);
  win.webContents.on('console-message', (_ev, level, msg) => { if (level >= 2 && !/ResizeObserver|Security|DevTools/.test(msg)) errs.push(msg.slice(0, 200)); });
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c);
    const shot = async (n) => fs.writeFileSync(`${OUT}/${n}.png`, (await win.webContents.capturePage()).toPNG());
    const clickText = (sel, text) => js(`(()=>{const b=[...document.querySelectorAll(${JSON.stringify(sel)})].find(b=>b.textContent.trim().includes(${JSON.stringify(text)}));if(!b)return false;b.click();return true})()`);
    const setVal = (sel, v) => js(`(()=>{const i=document.querySelector(${JSON.stringify(sel)});if(!i)return false;const proto=i.tagName==='SELECT'?HTMLSelectElement.prototype:i.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(i,${JSON.stringify(v)});i.dispatchEvent(new Event(i.tagName==='SELECT'?'change':'input',{bubbles:true}));return true})()`);
    const toast = () => js(`document.querySelector('.toast')?.innerText ?? ''`);
    const rowTitles = () => js(`[...document.querySelectorAll('.spec-lib__list tbody tr td b')].map(b=>b.innerText)`);
    const pickRow = (title) => js(`(()=>{const r=[...document.querySelectorAll('.spec-lib__list tbody tr')].find(r=>r.querySelector('td b')?.innerText===${JSON.stringify(title)});if(!r)return false;r.click();return true})()`);
    const openLib = async () => { await clickText('header button', '라이브러리'); await sleep(700); };
    const closeLib = async () => { await js(`document.querySelector('.spec-lib .icon-btn[aria-label="닫기"]').click(); 0`); await sleep(400); };
    const palette = () => js(`Object.fromEntries([...document.querySelectorAll('.palette__group')].map(g=>[g.querySelector('h3').innerText,[...g.querySelectorAll('.palette__item b')].map(b=>b.innerText)]))`);
    try {
      await sleep(3500);
      await js(`window.confirm = () => true; window.prompt = () => '제주상사'; 0`);
      const p0 = await palette();
      check('팔레트: 라이브러리 기종이 대분류 묶음에 (카지노 2, 센서 1)', p0['카지노']?.includes('엔젤 슈 BAC-01') && p0['카지노']?.includes('엔젤 슈 BAC-02') && p0['센서']?.includes('리더 R1'), JSON.stringify({ k: p0['카지노']?.filter((x) => x.startsWith('엔젤')), s: p0['센서']?.filter((x) => x.startsWith('리더')) }));
      // 1) 창·필터
      await openLib();
      check('라이브러리 창: 3종, 코드 열', (await rowTitles()).length === 3 && (await js(`document.querySelector('.spec-lib__list tbody').innerText.includes('ANGEL-BAC01')`)));
      await setVal('.spec-lib__filters select[aria-label="대분류"]', '센서'); await sleep(200);
      check('대분류 필터: 센서 → 1종', JSON.stringify(await rowTitles()) === '["리더 R1"]');
      await setVal('.spec-lib__filters select[aria-label="대분류"]', ''); await sleep(200);
      // 2) 단종 + 대체 기종
      await pickRow('엔젤 슈 BAC-01'); await sleep(300);
      await js(`document.querySelector('.spec-lib__status input[aria-label="단종"]').click(); 0`); await sleep(400);
      await setVal('.spec-lib__detail select[aria-label="대체 기종"]', 's-b'); await sleep(500);
      check('단종 + 대체 기종 저장', top('s-a').info.status === 'discontinued' && top('s-a').info.replacedBy === 's-b', JSON.stringify(top('s-a').info));
      await setVal('.spec-lib__filters select[aria-label="상태"]', 'discontinued'); await sleep(200);
      check('상태 필터: 단종 → 1종', JSON.stringify(await rowTitles()) === '["엔젤 슈 BAC-01"]');
      await setVal('.spec-lib__filters select[aria-label="상태"]', 'all'); await sleep(200);
      await shot('01-library');
      await closeLib();
      const p1 = await palette();
      check('단종 기종은 팔레트에서 빠짐', !p1['카지노']?.includes('엔젤 슈 BAC-01') && p1['카지노']?.includes('엔젤 슈 BAC-02'));
      // 3) 도면 알림 → 대체 기종으로 바꾸기
      const ban = await js(`document.querySelector('.disc-banner')?.innerText ?? ''`);
      check('도면 알림: 단종 기종 장비 1대 · 대체 기종 있음 1대', ban.includes('단종 기종 장비 1대') && ban.includes('대체 기종 있음 1대'), ban);
      await shot('02-banner');
      await clickText('.disc-banner button', '대체 기종으로 바꾸기'); await sleep(800);
      const t1 = await toast();
      const model = await js(`document.querySelector('.react-flow__node[data-id="n1"] .device__model')?.innerText`);
      const edges = await js(`document.querySelectorAll('.react-flow__edge').length`);
      check('대체 기종으로 바뀜: 모델 BAC-02, 케이블 유지, 알림 사라짐', model === 'BAC-02' && edges === 1 && !(await js(`!!document.querySelector('.disc-banner')`)) && t1.includes('1대'), `${model} ${edges} ${t1}`);
      win.webContents.send('menu', 'undo'); await sleep(700);
      check('Ctrl+Z → 다시 단종 기종, 알림 다시', (await js(`document.querySelector('.react-flow__node[data-id="n1"] .device__model')?.innerText`)) === 'BAC-01' && (await js(`!!document.querySelector('.disc-banner')`)));
      await js(`document.querySelector('.disc-banner .icon-btn').click(); 0`); await sleep(300);
      check('알림 닫기', !(await js(`!!document.querySelector('.disc-banner')`)));
      // 4) 여러 개 골라 공급사 (prompt → 제주상사)
      await openLib();
      await js(`[...document.querySelectorAll('.spec-lib__list tbody tr')].filter(r=>['엔젤 슈 BAC-02','리더 R1'].includes(r.querySelector('td b')?.innerText)).forEach(r=>r.querySelector('input[type=checkbox]').click()); 0`); await sleep(200);
      check('고르면 일괄 단추', (await js(`document.querySelector('.spec-lib__bulk')?.innerText ?? ''`)).includes('2종 고름'));
      await clickText('.spec-lib__bulk button', '공급사'); await sleep(600);
      check('일괄 공급사: 2종 제주상사 (버전 그대로)', top('s-b').info.supplier === '제주상사' && top('s-c').info.supplier === '제주상사' && top('s-b').ver === 1 && !top('s-a').info.supplier);
      // 5) 분류·크기 → 새 버전
      await pickRow('리더 R1'); await sleep(300);
      await setVal('.spec-lib__detail input[aria-label="대분류"]', 'RFID');
      await setVal('.spec-lib__detail input[aria-label="가로"]', '100'); await setVal('.spec-lib__detail input[aria-label="높이"]', '50'); await setVal('.spec-lib__detail input[aria-label="깊이"]', '30'); await sleep(200);
      await clickText('.spec-lib__detail button', 'v2로 저장'); await sleep(600);
      const c2 = top('s-c');
      check('대분류·크기 고침 → v2 (관리 항목은 그대로)', c2.ver === 2 && c2.data.category === 'RFID' && JSON.stringify(c2.data.size3d) === '{"w":100,"h":50,"d":30}' && c2.info.supplier === '제주상사', JSON.stringify({ v: c2.ver, c: c2.data.category, z: c2.data.size3d }));
      // 6) 검색 (공급사)
      await setVal('.spec-lib .lib__search', '제주'); await sleep(200);
      check('검색: 공급사 "제주" → 2종', (await rowTitles()).length === 2);
      await setVal('.spec-lib .lib__search', ''); await sleep(200);
      // 7) CSV 내보내기 → 고쳐서 가져오기
      const csvp = `${OUT}/lib.csv`; saveQueue.push(csvp);
      await clickText('.spec-lib .pe__foot button', 'CSV 내보내기'); await sleep(900);
      const csv = fs.existsSync(csvp) ? fs.readFileSync(csvp, 'utf8') : '';
      check('CSV 내보내기: 열 이름·코드·단종·공급사·포트 표기', csv.startsWith('﻿"기종코드"') && csv.includes('"ANGEL-BAC01"') && csv.includes('"단종"') && csv.includes('"제주상사"') && csv.includes('"HDMI 출력×1, LAN 양방향×1"'), csv.split('\n')[1]);
      const lines = csv.replace(/^﻿/, '').split('\r\n');
      const head = lines[0].split(',').map((h) => h.replace(/"/g, ''));
      // 포트 칸에 쉼표가 있으므로 칸을 나누지 않고 B 줄의 "공급사","단가"만 바꿈
      const edited = lines.map((l) => (l.startsWith('"ANGEL-BAC02"') ? l.replace('"제주상사",""', '"제주상사","990000"') : l));
      const blank = head.map(() => '""');
      const set = (name, v) => { blank[head.indexOf(name)] = `"${v}"`; };
      set('기종코드', 'NEW-9'); set('규격이름', '새 장비'); set('대분류', '네트워크/전원'); set('포트', 'LAN 양방향×2'); set('상태', '사용 중');
      edited.push(blank.join(','));
      const csv2 = `${OUT}/lib-edited.csv`; fs.writeFileSync(csv2, '﻿' + edited.join('\r\n'));
      openQueue.push(csv2);
      await clickText('.spec-lib .pe__foot button', 'CSV 가져오기'); await sleep(1200);
      const t2 = await toast();
      const nw = lib().find((x) => x.info?.code === 'NEW-9');
      check('CSV 가져오기: 단가 반영(버전 그대로), 새 기종(포트 2), 안내', top('s-b').info.price === 990000 && top('s-b').ver === 1 && nw && nw.data.ports.length === 2 && nw.data.category === '네트워크/전원' && t2.includes('새 기종 1') && t2.includes('정보 수정 1'), `${t2} ${JSON.stringify(nw?.data.ports.map((p) => p.name))}`);
      check('같은 CSV를 다시 가져와도 버전이 늘지 않음', lib().filter((x) => x.id === 's-c').length === 2);
      // 8) 묶음: 구매 정보 빼고
      await clickText('.spec-lib .pe__foot button', '묶음'); await sleep(800);
      await js(`[...document.querySelectorAll('.bdl label.check')].find(l=>l.innerText.includes('구매 정보')).querySelector('input').click(); 0`); await sleep(200);
      const wd = `${OUT}/외부용.wdlib`; saveQueue.push(wd);
      await clickText('.bdl__actions button', '내보내기'); await sleep(900);
      const b = fs.existsSync(wd) ? JSON.parse(fs.readFileSync(wd, 'utf8')) : null;
      check('묶음: 구매 정보 뺌 (공급사·단가 없음, 코드는 있음)', b && b.specs.length > 0 && b.specs.every((x) => !x.info?.supplier && x.info?.price == null) && b.specs.some((x) => x.info?.code === 'ANGEL-BAC02'));
      await shot('03-final');
    } catch (e) { check('스크립트 오류 없음', false, String(e.stack || e)); }
    check('콘솔 오류 없음', errs.length === 0, errs.join(' | '));
    fs.writeFileSync(`${OUT}/result.txt`, out.join('\n'));
    finished = true; app.exit(0);
  });
});
require(path.join(__dirname, '../../../electron/main.cjs'));
