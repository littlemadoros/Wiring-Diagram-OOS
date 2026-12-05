/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
// 장비 라이브러리 묶음(.wdlib): PC1에서 내보내기 → PC2(다른 라이브러리)에서 미리보기·지금 것 유지·덮어쓰기·예전 파일 가져오기
const { app, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const S = process.env.E2E_OUT || require('os').tmpdir() + '/wd-e2e', OUT = `${S}/e2e25-out`, UD = `${OUT}/ud`;
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(UD, { recursive: true });
app.setPath('userData', UD);
const demoTable = { id: 'tt-demo', name: '예시 테이블', kind: 'custom', w: 1800, d: 900, h: 750, seats: 6, felt: '#1f6b4a', pole: false, outline: { points: [[0, 0], [1800, 0], [1800, 900], [0, 900]] } };
const tpl = (name, model, ports) => ({ key: `user-${name}`, category: '내 장비', icon: '★', user: true, defaults: { name, model, category: '카지노', ports: Array.from({ length: ports }, (_, i) => ({ id: `p${i}`, name: `P${i}`, dir: 'io', signal: 'LAN' })) } });
const spec = (id, ver) => ({ id, ver, title: '엔젤아이 슈', name: '엔젤아이 슈', data: { model: 'BAC-01', ports: [] }, updatedAt: '2026-11-27' });
const write = (f, kind, key, list) => fs.writeFileSync(`${UD}/${f}`, JSON.stringify({ kind, version: 1, [key]: list }));
const read = (f, key) => { try { return JSON.parse(fs.readFileSync(`${UD}/${f}`, 'utf8'))[key]; } catch { return null; } };
// PC1 라이브러리
write('templates.json', 'wiring-diagram-templates', 'templates', [tpl('엔젤아이 슈', 'BAC-01', 2), tpl('리더', 'R1', 1)]);
write('specs.json', 'wiring-diagram-specs', 'specs', [spec('s-shoe', 1), spec('s-shoe', 2)]);
write('connectors.json', 'wiring-diagram-connectors', 'connectors', [{ id: 'c1', name: 'Molex 12P', pins: [{ pin: '1', name: '+24V' }] }]);
write('settings.json', 'wiring-diagram-settings', 'settings', { tableTypes: [demoTable] });

dialog.showMessageBox = async () => ({ response: 1 });
const saveQueue = [], openQueue = [];
dialog.showSaveDialog = async () => { const p = saveQueue.shift(); return p ? { canceled: false, filePath: p } : { canceled: true }; };
dialog.showOpenDialog = async () => { const p = openQueue.shift(); return p ? { canceled: false, filePaths: [p] } : { canceled: true, filePaths: [] }; };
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
    const clickText = (sel, text) => js(`(()=>{const b=[...document.querySelectorAll(${JSON.stringify(sel)})].find(b=>b.textContent.trim().includes(${JSON.stringify(text)}));if(!b)return false;b.click();return true})()`);
    const toast = () => js(`document.querySelector('.toast')?.innerText ?? ''`);
    const rows = () => js(`[...document.querySelectorAll('.bdl__row')].map(r=>r.innerText.replace(/\\s+/g,' ').replace('목록 보기','').trim())`);
    const setRadio = (label) => clickText('.bdl__mode label', label);
    const openImport = async (file) => {
      win.webContents.send('menu', 'libraryBundle'); await sleep(800);
      await clickText('.bdl .settings__tabs button', '가져오기'); await sleep(200);
      openQueue.push(file);
      await clickText('.bdl button', '파일 고르기'); await sleep(800);
    };
    try {
      // 시작 알림은 몇 초 뒤 사라지므로 일찍 읽음
      let t0 = '';
      for (let i = 0; i < 30 && !t0.includes('템플릿'); i++) { await sleep(150); t0 = await toast().catch(() => ''); }
      await sleep(1500);
      await js(`window.confirm = () => true; 0`);
      // 0) 시작할 때 예전 템플릿 → 장비 라이브러리 (엔젤아이 슈는 같은 이름·모델 규격이 있어 합침, 리더는 새 기종)
      const lib0 = read('specs.json', 'specs') ?? [];
      check('시작: 템플릿 2개 → 장비 라이브러리 (새 기종 1 · 합침 1), 원본 백업, 템플릿 파일 비움',
        t0.includes('템플릿 2개') && t0.includes('새 기종 1') && t0.includes('합침 1') && t0.includes('templates.before-v1.25.json') && fs.existsSync(`${UD}/templates.before-v1.25.json`) && (read('templates.json', 'templates') ?? []).length === 0 && new Set(lib0.map((x) => x.id)).size === 2 && lib0.every((x) => x.info?.code),
        `${t0} / ${JSON.stringify(lib0.map((x) => [x.title, x.ver, x.info?.code]))}`);
      check('팔레트: 리더는 "카지노" 묶음 (라이브러리 항목)', await js(`[...document.querySelectorAll('.palette__group')].some(g=>g.querySelector('h3')?.innerText==='카지노' && g.innerText.includes('리더'))`));
      // 1) PC1: 환경설정 > 장비 목록의 "라이브러리 묶음…" → 내보내기
      await js(`document.querySelector('header button[aria-label="환경설정"]').click(); 0`); await sleep(1000);
      const opened = await clickText('.settings__bar button', '라이브러리 묶음'); await sleep(1000);
      const exp = await rows();
      check('환경설정 → 라이브러리 묶음 창: 종류별 수', opened && exp.some((r) => r.startsWith('내 장비 템플릿 (예전 형식) 0개')) && exp.some((r) => r.includes('장비 라이브러리 2종') && r.includes('버전 3개')) && exp.some((r) => r.includes('3D 테이블 종류')), JSON.stringify(exp));
      check('구매 정보 빼기 고르기 보임', exp.some((r) => r.includes('구매 정보')));
      await js(`(()=>{const t=document.querySelector('.bdl textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(t,'본사 표준 v3');t.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`);
      await shot('01-export');
      const lib = `${OUT}/표준.wdlib`; saveQueue.push(lib);
      await clickText('.bdl__actions button', '내보내기'); await sleep(1200);
      const f = fs.existsSync(lib) ? JSON.parse(fs.readFileSync(lib, 'utf8')) : null;
      check('내보내기: .wdlib에 라이브러리 3버전·커넥터·테이블 종류 + 메모', f && f.kind === 'wiring-diagram-library' && f.templates.length === 0 && f.specs.length === 3 && f.connectors.length === 1 && f.tableTypes.length === 1 && f.note === '본사 표준 v3' && /장비 배선도/.test(f.app), f && JSON.stringify({ t: f.templates.length, s: f.specs.length, c: f.connectors.length, tt: f.tableTypes.length, note: f.note, app: f.app }));
      check('내보내기 안내', (await toast()).includes('내보냈습니다'), await toast());

      // 2) PC2 흉내: 다른 라이브러리 (리더만, 포트 3개, 템플릿으로) → 다시 불러오기 → 시작할 때 라이브러리로
      await js(`document.querySelector('.settings .icon-btn[aria-label="닫기"]')?.click(); 0`);
      fs.rmSync(`${UD}/templates.before-v1.25.json`, { force: true });
      write('templates.json', 'wiring-diagram-templates', 'templates', [tpl('리더', 'R1', 3)]);
      write('specs.json', 'wiring-diagram-specs', 'specs', []);
      fs.rmSync(`${UD}/connectors.json`, { force: true });
      write('settings.json', 'wiring-diagram-settings', 'settings', {});
      const reloaded = new Promise((r) => win.webContents.once('did-finish-load', r));
      win.reload(); await reloaded; await sleep(3000);
      await js(`window.confirm = () => true; 0`);
      const pc2 = read('specs.json', 'specs') ?? [];
      const readerId = pc2[0]?.id;
      check('PC2 시작: 리더 템플릿 → 라이브러리 (기종 코드 R1)', pc2.length === 1 && pc2[0].info?.code === 'R1' && pc2[0].data.ports.length === 3, JSON.stringify(pc2.map((x) => [x.title, x.info?.code])));

      // 3) 가져오기 미리보기: 리더는 id가 달라도 기종 코드가 같아 "변경"
      await openImport(lib);
      const pv = await rows();
      const info = await js(`document.querySelector('.bdl__info')?.innerText ?? ''`);
      check('미리보기: 장비 라이브러리 추가1(엔젤아이)·변경1(리더, 같은 기종 코드), 커넥터 추가1, 테이블 종류 추가1', pv.length === 3 && /장비 라이브러리 추가 1 변경 1/.test(pv[0]) && /커넥터 추가 1/.test(pv[1]) && /추가 1/.test(pv[2]), JSON.stringify(pv));
      check('미리보기: 만든 곳·메모 표시', info.includes('본사 표준 v3') && info.includes('장비 배선도'), info);
      check('바뀐 항목 처리 고르기 보임', await js(`!!document.querySelector('.bdl__mode')`));
      await js(`document.querySelector('.bdl__names summary')?.click(); 0`); await sleep(200);
      check('목록: 리더 = 기종 코드 R1 (다른 PC에서 등록)', (await js(`document.querySelector('.bdl__names')?.innerText ?? ''`)).includes('기종 코드 R1'));
      await shot('02-import-preview');
      await setRadio('지금 것 유지'); await sleep(200);
      await clickText('.bdl__actions button', '가져오기'); await sleep(1500);
      const t1 = await toast();
      await sleep(600); // 환경설정은 조금 뒤 저장
      const L1 = read('specs.json', 'specs') ?? [];
      const reader1 = L1.filter((x) => x.id === readerId).sort((a, b) => b.ver - a.ver);
      check('지금 것 유지: 엔젤아이 추가(2버전), 리더는 하나·포트 3 그대로', new Set(L1.map((x) => x.id)).size === 2 && reader1.length === 1 && reader1[0].data.ports.length === 3 && L1.filter((x) => x.title === '엔젤아이 슈').length === 2, JSON.stringify(L1.map((x) => [x.title, x.ver, x.data.ports.length])));
      check('커넥터·테이블 종류 저장', (read('connectors.json', 'connectors') ?? []).length === 1 && (read('settings.json', 'settings')?.tableTypes ?? []).length === 1);
      check('가져오기 안내: 종류별 수', t1.includes('장비 라이브러리 추가 1') && t1.includes('커넥터 추가 1'), t1);
      check('팔레트에 가져온 장비', await js(`[...document.querySelectorAll('.palette__item b')].some(b=>b.innerText==='엔젤아이 슈')`));

      // 4) 다시 가져오기 + 덮어쓰기: 리더가 지금 기종의 새 버전(v2, 포트 1)
      await openImport(lib);
      const pv2 = await rows();
      check('다시 미리보기: 리더만 변경 (나머지 같음 → 고를 수 없음)', /변경 1/.test(pv2[0]) && /같음 1/.test(pv2[0]) && /같음/.test(pv2[1]) && !(await js(`document.querySelectorAll('.bdl__row input[type=checkbox]')[1].checked`)), JSON.stringify(pv2));
      await setRadio('덮어쓰기'); await sleep(200);
      await clickText('.bdl__actions button', '가져오기'); await sleep(1500);
      const L2 = read('specs.json', 'specs') ?? [];
      const reader2 = L2.filter((x) => x.id === readerId).sort((a, b) => b.ver - a.ver);
      check('덮어쓰기: 리더 같은 id의 v2, 포트 1', new Set(L2.map((x) => x.id)).size === 2 && reader2[0]?.ver === 2 && reader2[0].data.ports.length === 1, JSON.stringify(reader2.map((x) => [x.ver, x.data.ports.length])));
      check('리더 장비가 도면에 있으면 갱신 표시 대상 (라이브러리 최신 v2)', reader2.length === 2);
      check('테이블 종류 사본 안 생김', (read('settings.json', 'settings')?.tableTypes ?? []).length === 1);

      // 5) 예전 단일 파일(템플릿 파일)도 같은 창에서 → 라이브러리로
      const old = `${OUT}/old-templates.json`;
      fs.writeFileSync(old, JSON.stringify({ kind: 'wiring-diagram-templates', version: 1, templates: [tpl('예전 장비', 'OLD-1', 1)] }));
      await openImport(old);
      const pv3 = await rows();
      check('예전 템플릿 파일: 템플릿만 추가 1', pv3.length === 1 && /추가 1/.test(pv3[0]), JSON.stringify(pv3));
      await clickText('.bdl__actions button', '가져오기'); await sleep(1200);
      const L3 = read('specs.json', 'specs') ?? [];
      check('예전 파일 → 장비 라이브러리 새 기종', new Set(L3.map((x) => x.id)).size === 3 && L3.some((x) => x.name === '예전 장비' && x.info?.code), JSON.stringify(L3.map((x) => x.title)));

      // 6) 잘못된 파일
      const bad = `${OUT}/bad.json`; fs.writeFileSync(bad, '{"kind":"wiring-diagram","nodes":[]}');
      await openImport(bad);
      check('다른 파일은 안내만', (await js(`document.querySelector('.bdl .warn-text')?.innerText ?? ''`)).includes('.wdlib') && !(await js(`!!document.querySelector('.bdl__row')`)));
      await js(`document.querySelector('.bdl .icon-btn[aria-label="닫기"]').click(); 0`); await sleep(300);
      await shot('03-final');
    } catch (e) { check('스크립트 오류 없음', false, String(e.stack || e)); }
    check('콘솔 오류 없음', errs.length === 0, errs.join(' | '));
    fs.writeFileSync(`${OUT}/result.txt`, out.join('\n'));
    finished = true; app.exit(0);
  });
});
require(path.join(__dirname, '../../../electron/main.cjs'));
