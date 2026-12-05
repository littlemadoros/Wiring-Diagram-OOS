/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
// 전체 기능 E2E 점검 (Electron, 대화상자는 가짜로 대체)
const { app, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const S = process.env.E2E_OUT || require('os').tmpdir() + '/wd-e2e', F = require('path').join(__dirname, '..', 'fixtures');
const OUT = `${S}/e2e-out`;
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
app.setPath('userData', `${OUT}/userdata`);
// 네트워크 기록: 프로그램이 바깥(인터넷)에 접속하지 않는지 끝에서 확인
app.commandLine.appendSwitch('log-net-log', `${OUT}/net.json`);

const log = [];
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); log.push(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };

// 대화상자 가짜
let saveQueue = [];
let openQueue = [];
let msgQueue = [];
const saveDialogs = [];
dialog.showSaveDialog = async (_w, opts) => { saveDialogs.push(opts.defaultPath); const p = saveQueue.shift(); return p ? { canceled: false, filePath: p } : { canceled: true }; };
dialog.showOpenDialog = async () => { const p = openQueue.shift(); return p ? { canceled: false, filePaths: [p] } : { canceled: true, filePaths: [] }; };
dialog.showMessageBox = async () => ({ response: msgQueue.length ? msgQueue.shift() : 2 });

const errs = [];
let finished = false;
app.on('before-quit', (e) => { if (!finished) e.preventDefault(); });
app.on('window-all-closed', () => {});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let started = false;
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  win.setSize(1700, 1050);
  win.webContents.on('console-message', (_ev, level, msg) => { if (level >= 2 && !/ResizeObserver|Electron Security|DevTools/.test(msg)) errs.push(msg.slice(0, 300)); });
  win.webContents.on('render-process-gone', (_e, d) => errs.push('RENDERER GONE ' + d.reason));
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c);
    const q = (sel) => js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const b=e.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2,w:b.width,h:b.height}})()`);
    const mouse = async (type, x, y, extra = {}) => win.webContents.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1, ...extra });
    const click = async (x, y) => { await mouse('mouseDown', x, y); await sleep(30); await mouse('mouseUp', x, y); await sleep(200); };
    const dblclick = async (x, y) => { await mouse('mouseDown', x, y, { clickCount: 1 }); await mouse('mouseUp', x, y, { clickCount: 1 }); await mouse('mouseDown', x, y, { clickCount: 2 }); await mouse('mouseUp', x, y, { clickCount: 2 }); await sleep(300); };
    const drag = async (x1, y1, x2, y2, steps = 12) => { await mouse('mouseDown', x1, y1); for (let i = 1; i <= steps; i++) { await mouse('mouseMove', x1 + ((x2 - x1) * i) / steps, y1 + ((y2 - y1) * i) / steps); await sleep(20); } await mouse('mouseUp', x2, y2); await sleep(300); };
    const key = async (keyCode, modifiers = []) => { win.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers }); win.webContents.sendInputEvent({ type: 'char', keyCode, modifiers }); win.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers }); await sleep(250); };
    const type = async (text) => { for (const ch of text) { win.webContents.sendInputEvent({ type: 'char', keyCode: ch }); await sleep(15); } await sleep(200); };
    const menu = async (cmd, wait = 600) => { win.webContents.send('menu', cmd); await sleep(wait); };
    const count = () => js(`({nodes:document.querySelectorAll('.react-flow__node-device').length, edges:document.querySelectorAll('.react-flow__edge').length, zones:document.querySelectorAll('.react-flow__node-zone').length, stubs:document.querySelectorAll('.react-flow__node-offpage').length, title:document.title})`);
    const shot = async (name) => fs.writeFileSync(`${OUT}/${name}.png`, (await win.webContents.capturePage()).toPNG());

    try {
      // 처음 실행은 느릴 수 있음 (CI 새 머신): 케이블이 그려질 때까지 최대 30초 기다림
      for (let i = 0; i < 60; i++) { await sleep(500); const k = await count(); if (i >= 4 && k.edges > 0) break; }
      await sleep(500);
      let c = await count();
      check('시작: 샘플 도면 표시', c.nodes > 0 && c.edges > 0, JSON.stringify(c));
      check('시작: 저장 안 된 표시 없음', !c.title.startsWith('●'), c.title);
      // v1.30.1: 시작 화면은 도면 전체가 보이게 (첫 장비 하나에 맞춰 2배로 확대되던 문제)
      const z0 = await js(`(()=>{const m=getComputedStyle(document.querySelector('.react-flow__viewport')).transform.match(/matrix\\(([^,]+)/);return m?+m[1]:1})()`);
      const allIn = await js(`(()=>{const p=document.querySelector('.react-flow__pane').getBoundingClientRect();return [...document.querySelectorAll('.react-flow__node-device')].every(n=>{const b=n.getBoundingClientRect();return b.left>=p.left-1&&b.right<=p.right+1&&b.top>=p.top-60&&b.bottom<=p.bottom+1})})()`);
      check('시작: 도면 전체가 화면에 맞춰짐', z0 < 1.5 && allIn, `확대 ${z0}`);

      // ── 새 도면 (변경 없으면 확인 없이) ──
      await menu('new', 800);
      c = await count();
      check('새 도면', c.nodes === 0 && c.edges === 0, JSON.stringify(c));

      // ── 빠른 추가로 장비 2대 ──
      const pane = await q('.react-flow__pane');
      await dblclick(pane.x - 380, pane.y - 120);
      check('더블클릭 → 빠른 추가 창', await js(`!!document.querySelector('.quick')`));
      await type('미디어');
      await key('Enter');
      await dblclick(pane.x + 330, pane.y - 120);
      await type('프리뷰');
      await key('Enter');
      c = await count();
      check('빠른 추가로 장비 2대', c.nodes === 2, JSON.stringify(c));

      // ── 포트끼리 끌어 연결 (출력 → 입력) ──
      const hs = await js(`(()=>{const out=[...document.querySelectorAll('.react-flow__node-device')].map(n=>[...n.querySelectorAll('.react-flow__handle')].map(h=>{const b=h.getBoundingClientRect();return {id:h.dataset.handleid,x:b.x+b.width/2,y:b.y+b.height/2,node:n.dataset.id}}));return out})()`);
      const mp = hs.find((l) => l.some((h) => h.id.startsWith('out-hdmi')));
      const mon = hs.find((l) => l.some((h) => h.id.startsWith('in-hdmi')));
      const a = mp.find((h) => h.id.startsWith('out-hdmi'));
      const b = mon.find((h) => h.id.startsWith('in-hdmi'));
      await drag(a.x, a.y, b.x, b.y, 20);
      c = await count();
      check('끌어서 케이블 연결', c.edges === 1, JSON.stringify(c));
      // 같은 입력에 또 연결 시도 → 거부
      const lan = mp.find((h) => h.id.startsWith('out-lan'));
      await drag(lan.x, lan.y, b.x, b.y, 20);
      c = await count();
      check('다른 신호/사용 중 입력 연결 거부', c.edges === 1, JSON.stringify(c));
      check('저장 안 됨 표시', (await count()).title.startsWith('●'));

      // ── 되돌리기 / 다시 실행 ──
      await sleep(500);
      await key('z', ['control']);
      await sleep(400);
      c = await count();
      check('Ctrl+Z 되돌리기 (케이블 연결 취소)', c.edges === 0, JSON.stringify(c));
      await key('y', ['control']);
      await sleep(400);
      c = await count();
      check('Ctrl+Y 다시 실행', c.edges === 1, JSON.stringify(c));

      // ── 전체 선택 → 복사 → 붙여넣기 ──
      await click(pane.x + 400, pane.y + 250);
      await key('a', ['control']);
      await key('c', ['control']);
      await key('v', ['control']);
      await sleep(400);
      c = await count();
      check('복사·붙여넣기 (장비 2 + 케이블 1)', c.nodes === 4 && c.edges === 2, JSON.stringify(c));
      const cableNos = await js(`[...document.querySelectorAll('.react-flow__edge-text')].map(t=>t.textContent.split(' ')[0]).sort().join(',')`);
      check('붙여넣은 케이블 번호가 겹치지 않음', new Set(cableNos.split(',')).size === 2, cableNos);

      // ── Delete 키로 선택 삭제 ──
      await key('Delete');
      await sleep(300);
      c = await count();
      check('Delete로 붙여넣은 항목 삭제', c.nodes === 2 && c.edges === 1, JSON.stringify(c));

      // ── 구역 추가 → Delete 키 삭제 ──
      await menu('addZone', 500);
      c = await count();
      check('구역 추가', c.zones === 1);
      await js(`document.activeElement?.blur(); 0`);
      const z = await q('.zone__label');
      await click(z.x, z.y);
      await key('Delete');
      c = await count();
      check('선택한 구역 Delete로 삭제', c.zones === 0, JSON.stringify(c));

      // ── 제목에 / 가 들어간 경우 저장 이름 ──
      await js(`(()=>{const i=[...document.querySelectorAll('input')].find(i=>i.value==='새 배선도');if(!i)return 0;const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(i,'2층 A/V 배선도');i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`);
      await sleep(300);
      const f1 = `${OUT}/doc1.wdg`;
      saveQueue.push(f1);
      await menu('saveAs', 1500);
      check('저장 파일 생성', fs.existsSync(f1));
      const lastName = saveDialogs.at(-1) ?? '';
      check('제목의 / : * ? 등은 저장 파일 이름에서 바뀜', !/[\\/:*?"<>|]/.test(path.basename(lastName)) && !lastName.includes('/'), JSON.stringify(lastName));
      c = await count();
      check('저장 후 저장 안 됨 표시 사라짐', !c.title.startsWith('●'), c.title);

      // ── 페이지 추가, 장비 이동 → 연결 기호 ──
      await click(pane.x + 400, pane.y + 250);
      await menu('addPage', 600);
      await menu('prevPage', 600);
      const dev = await q('.react-flow__node-device .device__head');
      await click(dev.x, dev.y);
      const moved = await js(`(()=>{const s=[...document.querySelectorAll('.props select')].find(s=>[...s.options].some(o=>o.textContent==='2페이지'));if(!s)return 0;const v=[...s.options].find(o=>o.textContent==='2페이지').value;const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;set.call(s,v);s.dispatchEvent(new Event('change',{bubbles:true}));return 1})()`);
      await sleep(600);
      c = await count();
      check('장비를 다른 페이지로 → 연결 기호 표시', moved && c.nodes === 1 && c.stubs === 1, JSON.stringify(c));

      // ── 다시 열기 왕복 ──
      const f2 = `${OUT}/doc2.wdg`;
      saveQueue.push(f2);
      await menu('saveAs', 1000);
      const saved = fs.readFileSync(f2, 'utf8');
      openQueue.push(f2);
      await menu('open', 1200);
      saveQueue.push(`${OUT}/doc3.wdg`);
      await menu('saveAs', 1000);
      const again = fs.readFileSync(`${OUT}/doc3.wdg`, 'utf8');
      check('저장 → 열기 → 저장 내용 동일', saved === again, `${saved.length} vs ${again.length}`);

      // ── 출력 ──
      for (const [cmd, ext] of [['exportPng', 'png'], ['exportSvg', 'svg'], ['exportPdf', 'pdf'], ['exportCsv', 'csv']]) {
        const p = `${OUT}/out.${ext}`;
        saveQueue.push(p);
        await menu(cmd, 3500);
        check(`${ext.toUpperCase()} 내보내기`, fs.existsSync(p) && fs.statSync(p).size > 200, fs.existsSync(p) ? `${fs.statSync(p).size}B` : '없음');
      }

      // ── 랙 구성도 화면 ──
      await menu('viewRack', 800);
      check('랙 구성도 화면 전환', await js(`!!document.querySelector('.rack-view, .racks, [class*=rack]')`));
      await menu('viewDiagram', 800);

      // ── 장비 라이브러리에 저장 → 묶음(.wdlib) 내보내기 (v1.25: 템플릿 대신 라이브러리) ──
      const dev2 = await q('.react-flow__node-device .device__head');
      await click(dev2.x, dev2.y);
      await js(`[...document.querySelectorAll('.props button')].find(b=>b.textContent.includes('라이브러리에 저장')).click(); 0`);
      await sleep(800);
      const libSpecs = (() => { try { return JSON.parse(fs.readFileSync(`${OUT}/userdata/specs.json`, 'utf8')).specs; } catch { return []; } })();
      check('라이브러리에 저장 → userData/specs.json (기종 코드 붙음)', libSpecs.length === 1 && !!libSpecs[0].info?.code, JSON.stringify(libSpecs.map((x) => [x.title, x.info?.code])));
      const tpl = `${OUT}/lib.wdlib`;
      saveQueue.push(tpl);
      await menu('exportTemplates', 800); // 예전 메뉴 → 묶음 창
      await js(`[...document.querySelectorAll('.bdl__actions button')].find(b=>b.textContent.includes('내보내기')).click(); 0`);
      await sleep(800);
      check('라이브러리 묶음 내보내기', fs.existsSync(tpl) && JSON.parse(fs.readFileSync(tpl, 'utf8')).specs.length === 1);

      // ── CSV 가져오기 (CP949 예시 파일) ──
      openQueue.push(require('path').join(__dirname, '../../../케이블목록-예시.csv'));
      await menu('importCsv', 3000);
      c = await count();
      check('CSV(CP949)로 도면 만들기 → 새 페이지', c.nodes > 0 && c.edges > 0, JSON.stringify(c));
      await shot('csv');

      // ── 저장 안 하고 닫기 → 저장 선택 ──
      c = await count();
      check('닫기 전 저장 안 됨 상태', c.title.startsWith('●'), c.title);
      msgQueue.push(0); // 저장
      const before = fs.statSync(`${OUT}/doc3.wdg`).mtimeMs;
      const closed = new Promise((r) => win.once('closed', r));
      win.close();
      await Promise.race([closed, sleep(4000)]);
      check('닫기 → 저장 선택 → 저장 후 창 닫힘', fs.statSync(`${OUT}/doc3.wdg`).mtimeMs > before);
    } catch (err) {
      check('E2E 스크립트 오류 없음', false, String(err && err.stack || err));
    }
    check('콘솔 오류 없음', errs.length === 0, errs.slice(0, 5).join(' | '));
    // v1.30.1: 바깥 접속 없음 (맞춤법 사전을 Google 서버에서 받으려던 것 등). localhost·file 은 괜찮음
    try {
      const net = fs.readFileSync(`${OUT}/net.json`, 'utf8');
      const hosts = [...new Set([...net.matchAll(/(?:https?|wss?):\/\/([a-z0-9.-]+)/gi)].map((m) => m[1].toLowerCase()))].filter((h) => !/^(localhost|127\.0\.0\.1)$/.test(h));
      check('바깥(인터넷) 접속 없음', hosts.length === 0, hosts.join(', '));
    } catch (e) { check('바깥(인터넷) 접속 없음', false, '네트워크 기록 없음: ' + e.message); }
    fs.writeFileSync(`${OUT}/result.txt`, log.join('\n'));
    finished = true;
    app.exit(0);
  });
});
require(require('path').join(__dirname, '../../../electron/main.cjs'));
