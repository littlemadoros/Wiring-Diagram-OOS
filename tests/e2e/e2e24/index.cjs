/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
// 리비전 기록: 첫 발행 → 보관함 저장, 수정 후 두 번째 발행(바뀐 점 자동), 버전 기록 "발행" 표시,
// 기록 고치기·지우기·되돌리기, PDF 표제란 리비전 표, 연결 파일에 기록 저장
const { app, dialog, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const S = process.env.E2E_OUT || require('os').tmpdir() + '/wd-e2e', OUT = `${S}/e2e24-out`;
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
app.setPath('userData', `${OUT}/ud`);
// 원본 테스트 파일을 덮어쓰지 않게 복사본을 엶 (보관함에 저장하면 연결된 파일도 갱신되므로)
const DOC = `${OUT}/rev-test.wdg`;
fs.copyFileSync(path.join(__dirname, '../e2e13/casino-kvm.wdg'), DOC);
process.argv.push(DOC);
dialog.showMessageBox = async () => ({ response: 1 });
const saveQueue = [];
dialog.showSaveDialog = async () => { const p = saveQueue.shift(); return p ? { canceled: false, filePath: p } : { canceled: true }; };
// PDF로 보내는 인쇄용 HTML을 가로채서 확인
let pdfHtml = '';
const handle = ipcMain.handle.bind(ipcMain);
ipcMain.handle = (ch, fn) => handle(ch, ch === 'export-pdf' ? (e, html, ...rest) => { pdfHtml = html; return fn(e, html, ...rest); } : fn);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = []; const errs = [];
const check = (n, ok, d = '') => out.push(`${ok ? 'PASS' : 'FAIL'} ${n}${d ? ' — ' + String(d).replace(/\n/g, ' ') : ''}`);
const nextRev = (s) => { const m = s.match(/^(.*?)([A-Y])$/); return m ? m[1] + String.fromCharCode(m[2].charCodeAt(0) + 1) : s.match(/^(.*?)(\d+)$/) ? s.replace(/\d+$/, (n) => String(+n + 1)) : s; };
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
    const setInput = (selExpr, v) => js(`(()=>{const i=${selExpr};if(!i)return false;const proto=i.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(i,${JSON.stringify(v)});i.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
    const newField = (label) => `[...document.querySelectorAll('.rvd__new label.field')].find(l=>l.querySelector('span').innerText.startsWith(${JSON.stringify(label)}))?.querySelector('input,textarea')`;
    const toast = () => js(`document.querySelector('.toast')?.innerText ?? ''`);
    const metaRev = () => js(`[...document.querySelectorAll('.props label.field')].find(l=>l.innerText.startsWith('리비전'))?.querySelector('input').value`);
    const deselect = async () => { await js(`document.querySelector('.react-flow__pane').dispatchEvent(new MouseEvent('click',{bubbles:true})); 0`); await sleep(400); };
    const openFromPanel = async () => { await deselect(); const ok = await clickText('.props button', '리비전 기록·발행'); await sleep(1200); return ok; };
    const logRows = () => js(`[...document.querySelectorAll('.rvd__table tbody tr')].map(tr=>[...tr.querySelectorAll('input')].map(i=>i.value))`);
    try {
      await sleep(3500);
      await js(`window.confirm = () => true; 0`);
      await deselect();
      const rev0 = await metaRev();
      check('도면 정보에 리비전 기록·발행 단추 (기록 없음)', await js(`document.querySelector('.meta-rev')?.innerText.includes('아직 발행 기록 없음')`), rev0);

      // 1) 첫 발행
      await openFromPanel();
      const d1 = await js(`({rev:document.querySelector('input[aria-label="새 리비전"]').value, desc:document.querySelector('.rvd__new textarea').value, btn:[...document.querySelectorAll('.rvd__actions button')].map(b=>b.innerText).join()})`);
      check('첫 발행 제안: 지금 리비전 그대로 · "최초 발행" · 발행하고 저장', d1.rev === rev0 && d1.desc === '최초 발행' && d1.btn.includes('발행하고 저장'), JSON.stringify(d1));
      await setInput(newField('작성'), '홍작성'); await setInput(newField('검토'), '김검토'); await setInput(newField('승인'), '이승인');
      await shot('01-first-issue');
      await clickText('.rvd__actions button', '발행'); await sleep(2500);
      const t1 = await toast();
      check('발행 → 창 닫힘, 보관함 v1로 저장', /v1/.test(t1) && !(await js(`!!document.querySelector('.rvd')`)), t1);

      // 2) 장비 하나 고친 뒤 두 번째 발행
      await js(`document.querySelector('.react-flow__node-device .device__head').dispatchEvent(new MouseEvent('click',{bubbles:true})); 0`); await sleep(600);
      const renamed = await setInput(`[...document.querySelectorAll('.props label.field')].find(l=>l.querySelector('span')?.innerText==='장비명')?.querySelector('input')`, '리비전 시험 장비');
      await sleep(800);
      await openFromPanel();
      const d2 = await js(`({rev:document.querySelector('input[aria-label="새 리비전"]').value, desc:document.querySelector('.rvd__new textarea').value, base:[...document.querySelectorAll('.rvd__new label.field span')].map(s=>s.innerText).find(t=>t.startsWith('바뀐 내용')), by:${newField('작성')}.value, ck:${newField('검토')}.value, ap:${newField('승인')}.value})`);
      const rev2 = nextRev(rev0);
      check('두 번째 제안: 다음 기호 · 지난 발행(보관함 v1) 이후 바뀐 점 · 작성/검토/승인 이어받음',
        renamed && d2.rev === rev2 && /장비/.test(d2.desc) && d2.base.includes('보관함 v1') && d2.by === '홍작성' && d2.ck === '김검토' && d2.ap === '이승인', JSON.stringify(d2));
      // 이미 있는 기호는 막힘
      await setInput(`document.querySelector('input[aria-label="새 리비전"]')`, rev0); await sleep(200);
      check('이미 있는 기호는 발행 막힘', await js(`document.querySelector('.rvd__actions button').disabled && !!document.querySelector('.rvd .warn-text')`));
      await setInput(`document.querySelector('input[aria-label="새 리비전"]')`, rev2);
      await setInput(newField('바뀐 내용'), '리비전 시험 장비 이름 변경'); await sleep(200);
      await clickText('.rvd__actions button', '발행'); await sleep(2500);
      const t2 = await toast();
      await deselect();
      check('두 번째 발행 → v2 저장, 지금 리비전 바뀜', /v2/.test(t2) && (await metaRev()) === rev2, `${t2} / ${await metaRev()}`);
      check('도면 정보: 기록 2개 · 최근 Rev', await js(`document.querySelector('.meta-rev').innerText.includes('발행 기록 2개')`), await js(`document.querySelector('.meta-rev').innerText`));

      // 3) 버전 기록: 발행 표시 2개, 리비전 기록 단추
      await js(`[...document.querySelectorAll('header button')].find(b=>b.innerText.startsWith('버전')).click(); 0`); await sleep(1500);
      const chips = await js(`[...document.querySelectorAll('.ver__item')].map(i=>[...i.querySelectorAll('.chip')].map(c=>c.innerText).join('|'))`);
      check('버전 기록: 발행한 두 버전에 "발행" 표시', chips.filter((c) => c.includes('발행')).length === 2, JSON.stringify(chips));
      await shot('02-versions');
      await clickText('.ver button', '리비전 기록'); await sleep(1000);
      const rows = await logRows();
      check('버전 기록 → 리비전 기록 창: 2줄, 최근이 위', rows.length === 2 && rows[0][0] === rev2 && rows[1][0] === rev0 && rows[0][2] === '리비전 시험 장비 이름 변경', JSON.stringify(rows));
      await shot('03-revision-log');

      // 4) 기록 고치기·지우기 → 되돌리기
      await setInput(`document.querySelectorAll('.rvd__table tbody tr')[0].querySelector('input[aria-label="바뀐 내용"]')`, '이름 변경 (고침)'); await sleep(300);
      await js(`document.querySelectorAll('.rvd__table tbody tr')[1].querySelector('button').click(); 0`); await sleep(400);
      const rows2 = await logRows();
      check('기록 고치기·지우기', rows2.length === 1 && rows2[0][2] === '이름 변경 (고침)', JSON.stringify(rows2));
      await js(`document.querySelector('.rvd .icon-btn[aria-label="닫기"]').click(); 0`); await sleep(400);
      await js(`document.querySelector('button[aria-label="실행 취소"]').click(); 0`); await sleep(600);
      await openFromPanel();
      const rows3 = await logRows();
      check('Ctrl+Z로 지운 기록 되돌림', rows3.length === 2, JSON.stringify(rows3));
      // 기록 표에서 이미 있는 기호로 바꾸면 막힘
      await setInput(`document.querySelectorAll('.rvd__table tbody tr')[0].querySelector('input[aria-label="리비전"]')`, rev0); await sleep(300);
      const rows4 = await logRows();
      check('기록 표: 겹치는 기호로는 안 바뀜 + 안내', rows4[0][0] === rev2 && (await js(`[...document.querySelectorAll('.rvd__log .warn-text')].some(p=>p.innerText.includes('이미 있어서'))`)), JSON.stringify(rows4.map((r) => r[0])));
      await js(`document.querySelector('.rvd .icon-btn[aria-label="닫기"]').click(); 0`); await sleep(300);
      // 메뉴 (파일 > 리비전 발행·기록, Ctrl+Shift+R)로 열기
      win.webContents.send('menu', 'revisions'); await sleep(1000);
      check('메뉴로 리비전 창 열기', await js(`!!document.querySelector('.rvd')`));
      await js(`document.querySelector('.rvd .icon-btn[aria-label="닫기"]').click(); 0`); await sleep(300);

      // 5) PDF 표제란
      const pdf = `${OUT}/rev.pdf`; saveQueue.push(pdf);
      win.webContents.send('menu', 'exportPdf'); await sleep(12000);
      const rv = pdfHtml.slice(pdfHtml.indexOf('<table class="rv">'), pdfHtml.indexOf('</table>', pdfHtml.indexOf('<table class="rv">')));
      check('PDF 저장 + 표제란 위 리비전 표 (최근이 위)', fs.existsSync(pdf) && rv.includes(`>${rev2}<`) && rv.indexOf(`>${rev2}<`) < rv.indexOf(`>${rev0}<`), rv.slice(0, 160));
      check('PDF 표제란: 작성/검토/승인 · 발행일', pdfHtml.includes('홍작성 / 김검토 / 이승인') && /<th>발행일<\/th><td>\d{4}-\d{2}-\d{2}<\/td>/.test(pdfHtml));

      // 6) 연결 파일에도 기록 (보관함 저장 때 같이 갱신)
      const saved = JSON.parse(fs.readFileSync(DOC, 'utf8'));
      check('연결 파일(.wdg)에 리비전 기록 저장', saved.meta.revision === rev2 && saved.meta.revisions?.length === 2 && saved.meta.revisions[0].checked === '김검토', JSON.stringify(saved.meta.revisions?.map((r) => r.rev)));
      // 7) 발행한 뒤 되돌리면: 다시 열 때 보관함에 남은 발행 버전 안내
      const rev3 = nextRev(rev2);
      await openFromPanel();
      await clickText('.rvd__actions button', '발행'); await sleep(2500);
      const t3 = await toast();
      await deselect();
      await js(`document.querySelector('button[aria-label="실행 취소"]').click(); 0`); await sleep(800);
      await deselect();
      const back = await metaRev();
      await openFromPanel();
      const note = await js(`document.querySelector('.rvd__note')?.innerText ?? ''`);
      const prop = await js(`document.querySelector('input[aria-label="새 리비전"]').value`);
      check('발행 뒤 되돌림 → 같은 기호 다시 제안 + "보관함 v3에 발행 버전 남음" 안내', /v3/.test(t3) && back === rev2 && prop === rev3 && note.includes('v3') && note.includes(`Rev ${rev3} 발행`), `${t3} / ${back} / ${prop} / ${note}`);
      await shot('05-undone-issue');
      await js(`document.querySelector('.rvd .icon-btn[aria-label="닫기"]').click(); 0`); await sleep(300);
      await shot('04-final');
    } catch (e) { check('스크립트 오류 없음', false, String(e.stack || e)); }
    check('콘솔 오류 없음', errs.length === 0, errs.join(' | '));
    fs.writeFileSync(`${OUT}/result.txt`, out.join('\n'));
    finished = true; app.exit(0);
  });
});
require(path.join(__dirname, '../../../electron/main.cjs'));
