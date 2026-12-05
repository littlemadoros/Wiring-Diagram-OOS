/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
// 커넥터 라이브러리·분기 하네스: 기본 커넥터, 내 커넥터 저장·적용, 하네스 자동 결선, 핀 경로
// 예제 도면: tests/e2e/fixtures/game-cabinet.wdg (일반 예제, 실제 기종 자료 아님)
const { app, dialog } = require('electron');
const fs = require('fs');
const S = process.env.E2E_OUT || require('os').tmpdir() + '/wd-e2e', F = require('path').join(__dirname, '..', 'fixtures'), OUT = `${S}/e2e6-out`;
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
app.setPath('userData', `${OUT}/ud`);
dialog.showMessageBox = async () => ({ response: 1 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = []; const errs = [];
const check = (n, ok, d = '') => out.push(`${ok ? 'PASS' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`);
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
    const selectNodeByName = async (name) => { await clickText('.tabs button', '장비 목록'); await sleep(300); await js(`[...document.querySelectorAll('.cables__scroll tbody tr')].find(r=>r.cells[0].innerText.trim()===${JSON.stringify(name)}).click(); 0`); await sleep(900); };
    try {
      await sleep(3000);
      // 1) 커넥터 라이브러리 열기, 기본 커넥터 확인, 복사해서 내 커넥터 저장
      await clickText('.toolbar button', '커넥터'); await sleep(800);
      const n = await js(`document.querySelectorAll('.conn__item').length`);
      check('커넥터 라이브러리: 기본 커넥터 목록', n > 40, String(n));
      await js(`(()=>{const i=document.querySelector('.conn .lib__search');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'Mini-Fit Jr 6P');i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`); await sleep(300);
      await js(`document.querySelector('.conn__item').click(); 0`); await sleep(400);
      const pn = await js(`document.querySelector('.conn__info')?.innerText`);
      check('Mini-Fit Jr 6P 부품번호 표시', /39-01-2060/.test(pn) && /39-00-0039/.test(pn), pn);
      check('핀 배치 그림 2×3', (await js(`document.querySelectorAll('.conn .pinlayout__cell').length`)) === 6);
      await clickText('.conn .lib__foot button', '복사해서 편집'); await sleep(300);
      await js(`(()=>{const i=document.querySelector('.conn__detail input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'호퍼 6P (예제)');i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`);
      await js(`(()=>{const ins=[...document.querySelectorAll('.conn .tbl__table tbody tr')].map(r=>r.querySelectorAll('input')[1]);['+12V','GND','HOP_OUT','HOP_EMPTY','',''].forEach((v,k)=>{if(!v)return;const i=ins[k];Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,v);i.dispatchEvent(new Event('input',{bubbles:true}))});return 1})()`);
      await clickText('.conn .lib__foot button', '내 커넥터로 저장'); await sleep(800);
      const saved = fs.existsSync(`${OUT}/ud/connectors.json`) ? JSON.parse(fs.readFileSync(`${OUT}/ud/connectors.json`, 'utf8')) : null;
      check('내 커넥터 저장 (connectors.json)', saved?.connectors?.[0]?.name === '호퍼 6P (예제)' && saved.connectors[0].pins[2].name === 'HOP_OUT', JSON.stringify(saved?.connectors?.[0]?.pins?.slice(0, 3)));
      await shot('library');
      await js(`document.querySelector('.conn .lib__head .icon-btn').click(); 0`); await sleep(400);

      // 2) 호퍼 포트에 내 커넥터 적용
      await selectNodeByName('호퍼');
      await js(`document.querySelectorAll('.port-block .port-more')[0].click(); 0`); await sleep(300);
      await js(`document.querySelector('.port-detail .input-btn .btn').click(); 0`); await sleep(800);
      await js(`[...document.querySelectorAll('.conn__item')].find(b=>b.textContent.includes('호퍼 6P (예제)')).click(); 0`); await sleep(300);
      await clickText('.conn .lib__foot button', '이 커넥터 적용'); await sleep(600);
      const info = await js(`document.querySelector('.port-detail')?.innerText.replace(/\\s+/g,' ')`);
      check('포트에 커넥터 적용 → 6핀, 부품번호', info?.includes('6핀') && info.includes('39-01-2060'), info?.slice(0, 160));

      // 3) 하네스 장비: 내부 결선 편집 창 + 자동 결선 (본선·호퍼 분기 핀맵 입력 후)
      await selectNodeByName('Hopper/Coin 하네스');
      const hs = await js(`document.querySelector('.props').innerText.includes('분기 하네스')`);
      check('하네스 장비 속성: 분기 하네스 섹션', hs);
      // 본선·호퍼 분기에 같은 커넥터 적용
      for (const k of [0, 2]) {
        await js(`document.querySelectorAll('.port-block .port-more')[${k}].click(); 0`); await sleep(300);
        await js(`document.querySelector('.port-detail .input-btn .btn').click(); 0`); await sleep(800);
        await js(`[...document.querySelectorAll('.conn__item')].find(b=>b.textContent.includes('호퍼 6P (예제)')).click(); 0`); await sleep(300);
        await clickText('.conn .lib__foot button', '이 커넥터 적용'); await sleep(500);
      }
      await clickText('.props button', '하네스 결선 편집'); await sleep(500);
      await clickText('.tbl button', '핀 이름으로 자동 결선'); await sleep(300);
      const rows = await js(`document.querySelectorAll('.tbl .tbl__table tbody tr').length`);
      await shot('harness-dialog');
      await clickText('.tbl .pe__foot button', '저장'); await sleep(600);
      check('하네스 자동 결선 4선 (+12V, GND, HOP_OUT, HOP_EMPTY)', rows === 4, String(rows));
      // 4) 핀맵·결선 탭: 백플레인에서 호퍼까지 경로는 백플레인 28 핀맵이 없어 미표시, 하네스 결선 행 4개
      await clickText('.tabs button', '핀맵·결선'); await sleep(500);
      const hrows = await js(`[...document.querySelectorAll('.elec-split--pins table')[1].querySelectorAll('tbody tr')].filter(r=>r.innerText.includes('⑂')).length`);
      check('결선 표에 하네스 결선 4행', hrows === 4, String(hrows));
      const ends = await js(`[...document.querySelectorAll('.elec-split--pins table')[0].querySelectorAll('tbody tr')].filter(r=>r.innerText.includes('호퍼')).map(r=>r.cells[5].innerText)`);
      check('호퍼 핀 → 하네스 → 메인 보드 J8 (핀맵 없음)', ends.length === 6 && ends.slice(0,4).every(e=>e.includes('J8 Hopper/Coin-?')), JSON.stringify(ends.slice(0, 3)));
      await shot('pins-tab');
    } catch (e) { check('스크립트 오류 없음', false, String(e.stack || e)); }
    check('콘솔 오류 없음', errs.length === 0, errs.join(' | '));
    fs.writeFileSync(`${OUT}/result.txt`, out.join('\n'));
    finished = true; app.exit(0);
  });
});
require(require('path').join(__dirname, '../../../electron/main.cjs'));
