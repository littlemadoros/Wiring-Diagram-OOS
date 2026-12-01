/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
// v1.27 프로젝트: 보관함에서 프로젝트 만들기, 도면 지정·도면번호 자동, 프로젝트 전체에서 겹치지 않는 케이블 번호,
// 여러 도면 옮기기·겹침 점검, 도면 상태, 프로젝트 정보 고치면 표제란 사본 갱신, PDF 표제란
const { app, dialog, ipcMain } = require('electron');
const fs = require('fs');
const S = process.env.E2E_OUT || require('os').tmpdir() + '/wd-e2e', OUT = `${S}/e2e28-out`;
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
app.setPath('userData', `${OUT}/ud`);
dialog.showMessageBox = async () => ({ response: 1 });
let pdfHtml = '';
const handle = ipcMain.handle.bind(ipcMain);
ipcMain.handle = (ch, fn) => handle(ch, ch === 'export-pdf' ? async (_e, html) => { pdfHtml = html; return null; } : fn);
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
    const menu = async (cmd, ms = 900) => { win.webContents.send('menu', cmd); await sleep(ms); };
    const shot = async (n) => fs.writeFileSync(`${OUT}/${n}.png`, (await win.webContents.capturePage()).toPNG());
    const clickText = (sel, text) => js(`(()=>{const b=[...document.querySelectorAll(${JSON.stringify(sel)})].find(b=>b.textContent.trim().includes(${JSON.stringify(text)}));if(!b)return false;b.click();return true})()`);
    const setVal = (selExpr, v) => js(`(()=>{const i=${selExpr};if(!i)return false;const proto=i.tagName==='SELECT'?HTMLSelectElement.prototype:i.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(i,${JSON.stringify(v)});i.dispatchEvent(new Event(i.tagName==='SELECT'?'change':'input',{bubbles:true}));return true})()`);
    const deselect = async () => { await js(`document.querySelector('.react-flow__pane')?.dispatchEvent(new MouseEvent('click',{bubbles:true})); 0`); await sleep(400); };
    const metaField = (label) => js(`[...document.querySelectorAll('.props label.field')].find(l=>l.querySelector('span')?.innerText===${JSON.stringify(label)})?.querySelector('input,select')?.value`);
    const cableNos = () => js(`[...document.querySelectorAll('.cables tbody tr')].map(tr=>tr.querySelector('td.mono')?.innerText).filter(Boolean)`);
    const toast = () => js(`document.querySelector('.toast')?.innerText ?? ''`);
    const projectOf = async () => ({ proj: await js(`document.querySelector('select[aria-label="프로젝트"]')?.selectedOptions[0]?.innerText`), disc: await js(`document.querySelector('select[aria-label="분야"]')?.value`), no: await metaField('도면번호'), site: await metaField('현장'), author: await metaField('작성자') });
    const libRows = () => js(`[...document.querySelectorAll('.lib__table tbody tr[data-id]')].map(tr=>[...tr.querySelectorAll('td')].slice(1,6).map(td=>td.querySelector('select')?.value ?? td.innerText.trim()))`);
    try {
      await sleep(3500);
      await js(`window.confirm = () => true; window.__alerts = []; window.alert = (m) => window.__alerts.push(String(m)); 0`);
      // 0) 프로젝트가 없을 때 도면 정보 안내
      await deselect();
      check('도면 정보: 프로젝트 칸 (미분류) + 만들기 안내', (await js(`document.querySelector('select[aria-label="프로젝트"]')?.value`)) === '' && (await js(`document.querySelector('.meta-proj .hint')?.innerText.includes('프로젝트를 만드세요')`)));

      // 1) 보관함 → 새 프로젝트
      await menu('library', 1200);
      check('보관함: 왼쪽 프로젝트 목록 (전체·미분류)', await js(`!!document.querySelector('.lib__projects') && [...document.querySelectorAll('.lib__proj b')].map(b=>b.innerText).join()==='전체,미분류'`));
      await clickText('.lib__projects button', '+ 새 프로젝트'); await sleep(500);
      const f = (aria) => `document.querySelector('.proj-dlg [aria-label="${aria}"]')`;
      await setVal(f('프로젝트 번호'), 'MH 26'); await setVal(f('프로젝트 이름'), '메인홀 비디오월 리뉴얼');
      await setVal(f('현장'), '메인홀'); await setVal(f('발주처'), '그랜드'); await setVal(f('기본 작성자'), '작은항해자');
      check('도면번호 형식 예시', (await js(`document.querySelector('.proj-dlg .hint b')?.innerText`)) === 'MH-26-AV-001');
      await shot('01-new-project');
      await clickText('.proj-dlg .pe__foot button', '저장'); await sleep(1200);
      const head = await js(`document.querySelector('.lib__projhead')?.innerText ?? ''`);
      check('저장 → 그 프로젝트가 골라짐 (번호 정리: MH-26)', head.includes('MH-26') && head.includes('메인홀 비디오월 리뉴얼') && head.includes('현장 메인홀') && head.includes('발주 그랜드'), head.replace(/\n/g, ' / '));
      // 같은 번호 다시 → 거절
      await clickText('.lib__projects button', '+ 새 프로젝트'); await sleep(400);
      await setVal(f('프로젝트 번호'), 'mh-26'); await setVal(f('프로젝트 이름'), '중복');
      await clickText('.proj-dlg .pe__foot button', '저장'); await sleep(600);
      const dupErr = await js(`document.querySelector('.proj-dlg .lib__error')?.innerText ?? ''`);
      check('같은 프로젝트 번호는 거절 (대소문자 무시)', /이미 있습니다/.test(dupErr), dupErr);
      await clickText('.proj-dlg .pe__foot button', '취소'); await sleep(300);

      // 2) 이 프로젝트에 새 도면 → 도면번호·현장·작성자 자동
      await clickText('.lib__projhead button', '이 프로젝트에 새 도면'); await sleep(1500);
      await deselect();
      const p1 = await projectOf();
      check('새 도면: 프로젝트·분야(AV)·도면번호 MH-26-AV-001·현장·작성자', p1.proj?.startsWith('MH-26') && p1.disc === 'AV' && p1.no === 'MH-26-AV-001' && p1.site === '메인홀' && p1.author === '작은항해자', JSON.stringify(p1));
      // 분야 바꾸면 자동 번호도 따라감 (묻지 않음)
      await setVal(`document.querySelector('select[aria-label="분야"]')`, 'NW'); await sleep(800);
      check('분야 NW → 도면번호 MH-26-NW-001', (await metaField('도면번호')) === 'MH-26-NW-001');
      await setVal(`document.querySelector('select[aria-label="분야"]')`, 'AV'); await sleep(800);

      // 3) 샘플(케이블 C-001…)을 도면 1로: 프로젝트 지정 후 저장
      await menu('sample', 1500);
      await deselect();
      const nosA = await cableNos();
      await setVal(`document.querySelector('select[aria-label="프로젝트"]')`, await js(`[...document.querySelector('select[aria-label="프로젝트"]').options].find(o=>o.innerText.startsWith('MH-26')).value`)); await sleep(1500);
      const pA = await projectOf();
      check('샘플 도면을 프로젝트로: 직접 적은 번호는 물어보고 MH-26-AV-001', pA.no === 'MH-26-AV-001' && pA.disc === 'AV', JSON.stringify(pA));
      await menu('save', 1800);
      check('도면 1 저장 (보관함 v1)', /v1/.test(await toast()), await toast());

      // 4) 도면 2: 같은 샘플을 NW로 → 케이블 번호가 겹쳐 새 번호로
      await menu('sample', 1500);
      await deselect();
      await setVal(`document.querySelector('select[aria-label="프로젝트"]')`, await js(`[...document.querySelector('select[aria-label="프로젝트"]').options].find(o=>o.innerText.startsWith('MH-26')).value`)); await sleep(1200);
      await setVal(`document.querySelector('select[aria-label="분야"]')`, 'NW'); await sleep(1500);
      const nosB = await cableNos();
      const maxA = Math.max(...nosA.map((n) => +n.match(/\d+/)[0]));
      const minB = Math.min(...nosB.map((n) => +n.match(/\d+/)[0]));
      check('도면 2: 겹친 케이블 번호를 도면 1 다음 번호로 바꿈', nosA.length > 5 && nosB.length === nosA.length && minB === maxA + 1 && !nosB.some((n) => nosA.includes(n)), `A ${nosA[0]}…${nosA.at(-1)} / B ${nosB[0]}…${nosB.at(-1)}`);
      check('도면 2: 도면번호 MH-26-NW-001, 겹침 경고 없음', (await metaField('도면번호')) === 'MH-26-NW-001' && !(await js(`!!document.querySelector('.meta-proj__warn')`)));
      await menu('save', 1800);

      // 5) 도면 1 다시 열기 → 새 케이블(붙여넣기)은 프로젝트 전체 최대 번호 다음
      await menu('library', 1200);
      const rows = await libRows();
      check('보관함 프로젝트 목록: 도면번호 순 2개, 분야·상태', rows.length === 2 && rows[0][0] === 'MH-26-AV-001' && rows[1][0] === 'MH-26-NW-001' && rows[0][2] === 'AV' && rows[0][3] === 'draft', JSON.stringify(rows));
      check('프로젝트 머리: 도면 2 · 케이블 합계, 겹침 없음', (await js(`document.querySelector('.lib__projhead').innerText`)).includes(`도면 2 · 케이블 ${nosA.length * 2}`) && !(await js(`!!document.querySelector('.lib__dups')`)));
      await shot('02-vault-project');
      // 상태 바꾸기 (새 버전 없이)
      await setVal(`document.querySelectorAll('.lib__table tbody tr[data-id] select.lib__status')[1]`, 'review'); await sleep(700);
      check('도면 상태 → 검토중 (그대로 남음)', (await libRows())[1][3] === 'review');
      await js(`[...document.querySelectorAll('.lib__table tbody tr[data-id]')][0].querySelector('.lib__actions .btn--primary').click(); 0`); await sleep(1800);
      await menu('selectAll', 300); await menu('copy', 300); await menu('paste', 900);
      const nosA2 = await cableNos();
      const added = nosA2.filter((n) => !nosA.includes(n));
      const maxB = Math.max(...nosB.map((n) => +n.match(/\d+/)[0]));
      check('도면 1에 붙여넣은 케이블: 도면 2 최대 번호 다음부터', added.length > 0 && Math.min(...added.map((n) => +n.match(/\d+/)[0])) === maxB + 1, `${added[0]}…${added.at(-1)} (도면 2 최대 C-${maxB})`);
      await menu('undo', 600);

      // 6) 미분류 도면을 여러 개 골라 프로젝트로 옮기기 → 겹침 점검
      await menu('sample', 1500);
      await js(`window.confirm = () => true; 0`);
      await menu('save', 1800); // 미분류로 저장
      await menu('new', 1200);
      await menu('library', 1200);
      await clickText('.lib__projects button', '미분류'); await sleep(500);
      check('미분류 목록: 1개', (await libRows()).length === 1);
      await js(`document.querySelector('.lib__table tbody tr[data-id] input[type=checkbox]').click(); 0`); await sleep(300);
      const moveVal = await js(`[...document.querySelector('select[aria-label="옮길 프로젝트"]').options].find(o=>o.innerText.startsWith('MH-26')).value`);
      await setVal(`document.querySelector('select[aria-label="옮길 프로젝트"]')`, moveVal); await sleep(1500);
      check('옮기기 → 미분류 비고, 프로젝트 도면 3', (await libRows()).length === 0 && (await js(`[...document.querySelectorAll('.lib__proj')].find(b=>b.innerText.includes('MH-26')).innerText`)).includes('3'));
      await js(`[...document.querySelectorAll('.lib__proj')].find(b=>b.innerText.includes('MH-26')).click(); 0`); await sleep(900);
      const dups = await js(`document.querySelector('.lib__dups')?.innerText ?? ''`);
      check('옮긴 도면과 겹치는 케이블 번호 경고', dups.includes('C-001') && dups.includes('MH-26-AV-001'), dups.slice(0, 120));
      await shot('03-dups');
      // 옮긴 도면 열기 → 도면 정보에 겹침 경고 → 고치기
      const movedId = await js(`[...document.querySelectorAll('.lib__table tbody tr[data-id]')].find(tr=>!tr.querySelectorAll('td')[1].innerText.trim().startsWith('MH-26')).dataset.id`);
      await js(`document.querySelector('.lib__table tbody tr[data-id="${movedId}"] .lib__actions .btn--primary').click(); 0`); await sleep(1800);
      await deselect();
      const warn = await js(`document.querySelector('.meta-proj__warn')?.innerText ?? ''`);
      check('열면 도면 정보에 겹침 경고', /케이블 번호 \d+개가 다른 도면과 겹칩니다/.test(warn), warn.slice(0, 80));
      await clickText('.meta-proj__warn button', '겹친 것만 새 번호로'); await sleep(800);
      const nosC = await cableNos();
      check('겹친 것만 새 번호 → 경고 사라짐, 모두 프로젝트에서 처음 쓰는 번호', !(await js(`!!document.querySelector('.meta-proj__warn')`)) && !nosC.some((n) => nosA.includes(n) || nosB.includes(n)), `${nosC[0]}…${nosC.at(-1)}`);
      await shot('04-fixed');
      await menu('save', 1800);

      // 7) 프로젝트 정보 고치기 → 열린 도면 표제란 사본 갱신, PDF 표제란
      await menu('library', 1200);
      await clickText('.lib__projhead button', '정보 고치기'); await sleep(500);
      await setVal(f('프로젝트 이름'), '메인홀 비디오월 2차');
      await clickText('.proj-dlg .pe__foot button', '저장'); await sleep(1000);
      await js(`document.querySelector('.lib .icon-btn[aria-label="닫기"]').click(); 0`); await sleep(1200);
      await deselect();
      check('프로젝트 이름 바꾸면 열린 도면 사본도 갱신', (await js(`document.querySelector('select[aria-label="프로젝트"]').selectedOptions[0].innerText`)).includes('2차'));
      await menu('exportPdf', 2500);
      check('PDF 표제란: 프로젝트 번호·이름·발주처·현장', pdfHtml.includes('프로젝트·현장') && pdfHtml.includes('MH-26') && pdfHtml.includes('메인홀 비디오월 2차') && pdfHtml.includes('(그랜드)'), pdfHtml ? 'html 있음' : 'html 없음');
      // 도면이 남은 프로젝트는 못 지움
      await menu('library', 1200);
      await clickText('.lib__projhead button', '정보 고치기'); await sleep(500);
      await clickText('.proj-dlg .pe__foot button', '프로젝트 지우기'); await sleep(800);
      const al = await js(`window.__alerts.join('|')`);
      check('도면이 있는 프로젝트는 지우기 거절', /도면 3개가 있습니다/.test(al), al);
      await clickText('.proj-dlg .pe__foot button', '취소'); await sleep(300);
      await js(`document.querySelector('.lib .icon-btn[aria-label="닫기"]').click(); 0`); await sleep(500);
    } catch (e) { check('스크립트 오류 없음', false, String(e.stack || e)); }
    check('콘솔 오류 없음', errs.length === 0, errs.join(' | '));
    fs.writeFileSync(`${OUT}/result.txt`, out.join('\n'));
    finished = true; app.exit(0);
  });
});
require(require('path').join(__dirname, '../../../electron/main.cjs'));
