/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
// v1.31 보관함 자동 백업: 시작 백업, 환경설정 → 백업 탭(폴더·남길 수·지금 백업), 오래된 것 정리,
// 못 쓰는 폴더 → 실패 표시, 백업에서 되살리기(되살리기 전 사본·빈 도면·보관함 열기), 데이터 파일 되살리기, 끌 때 백업
const { app, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const S = process.env.E2E_OUT || require('os').tmpdir() + '/wd-e2e', OUT = `${S}/e2e32-out`;
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const UD = `${OUT}/ud`;
app.setPath('userData', UD);
const openQueue = [];
dialog.showOpenDialog = async () => { const p = openQueue.shift(); return p ? { canceled: false, filePaths: [p] } : { canceled: true, filePaths: [] }; };
let box = { response: 1, checkboxChecked: false }; let lastBox = null;
dialog.showMessageBox = async (a, b) => { lastBox = b || a; return box; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = []; const errs = [];
const check = (n, ok, d = '') => out.push(`${ok ? 'PASS' : 'FAIL'} ${n}${d ? ' — ' + String(d).replace(/\n/g, ' ') : ''}`);
const AUTO = /^wiring-vault-auto-\d{8}-\d{6}(-\d+)?\.db$/;
const autos = (dir) => { try { return fs.readdirSync(dir).filter((n) => AUTO.test(n)).sort(); } catch { return []; } };
const countDrawings = (file) => { const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(file, { readOnly: true }); try { return db.prepare('SELECT COUNT(*) AS n FROM drawings WHERE deleted_at IS NULL').get().n; } finally { db.close(); } };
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
    const clickText = (sel, text) => js(`(()=>{const b=[...document.querySelectorAll(${JSON.stringify(sel)})].find(b=>b.textContent.trim().startsWith(${JSON.stringify(text)}));if(!b)return false;b.click();return true})()`);
    const setVal = (selExpr, v) => js(`(()=>{const i=${selExpr};if(!i)return false;const proto=i.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(i,${JSON.stringify(v)});i.dispatchEvent(new Event(i.tagName==='SELECT'?'change':'input',{bubbles:true}));return true})()`);
    const prep = () => js(`window.confirm = () => true; window.__alerts = []; window.alert = (m) => window.__alerts.push(String(m)); 0`);
    const openBackupTab = async () => { await menu('settings', 900); await clickText('.settings__tabs button', '백업'); await sleep(900); };
    const closeModal = async () => { await js(`document.querySelector('.modal .icon-btn[aria-label="닫기"]')?.click(); 0`); await sleep(400); };
    const panel = () => js(`(()=>({folder:document.querySelector('[data-testid=backup-folder]')?.innerText, last:document.querySelector('[data-testid=backup-last]')?.innerText, text:document.querySelector('.backup')?.innerText ?? ''}))()`);
    const toast = () => js(`document.querySelector('.toast')?.innerText ?? ''`);
    /** 다시 불러온 뒤 알림을 기다려 받기 (알림은 몇 초 뒤 사라짐) */
    const waitToast = async (re, ms = 8000) => { let t = ''; for (let i = 0; i < ms / 250; i++) { try { t = await toast(); } catch { t = ''; } if (re.test(t)) return t; await sleep(250); } return t; };
    const defDir = path.join(UD, 'backups');
    try {
      await sleep(3000);
      await prep();
      // 1) 샘플을 보관함에 저장 → 시작 8초 뒤 자동 백업 (바뀐 게 있으므로)
      await menu('save', 1500);
      check('샘플을 보관함에 저장', fs.existsSync(path.join(UD, 'library.db')));
      for (let i = 0; i < 20 && !autos(defDir).length; i++) await sleep(500);
      const first = autos(defDir);
      check('시작 뒤 자동 백업: 기본 폴더(사용자 데이터/backups)에 1개', first.length === 1, first.join());
      check('자동 백업 = 도면 1개, 장비 라이브러리 등 데이터 파일 포함', first.length === 1 && countDrawings(path.join(defDir, first[0])) === 1);
      const st0 = JSON.parse(fs.readFileSync(path.join(UD, 'autobackup-state.json'), 'utf8'));
      check('상태 파일: 마지막 백업 시각·지문', !!st0.lastAt && !!st0.fingerprint && !st0.lastError);

      // 2) 환경설정 → 백업 탭
      await openBackupTab();
      let p = await panel();
      check('백업 탭: 기본 폴더·마지막 백업·1개·PC 고장 경고', p.folder === defDir && /마지막 백업:/.test(p.last) && p.text.includes('자동 백업 1개') && p.text.includes('PC가 고장 나면'), JSON.stringify(p));
      await shot('01-backup-tab');
      // 3) 폴더 바꾸기 (USB 대신 다른 폴더) → 지금 백업
      const usb = `${OUT}/usb 백업`;
      fs.mkdirSync(usb, { recursive: true });
      fs.writeFileSync(path.join(usb, '내 백업.db'), 'x');
      openQueue.push(usb);
      await clickText('.backup button', '폴더 바꾸기'); await sleep(900);
      p = await panel();
      check('폴더 바꾸기 → 표시·경고 사라짐', p.folder === usb && !p.text.includes('PC가 고장 나면'), p.folder);
      await clickText('.backup button', '지금 백업'); await sleep(1500);
      p = await panel();
      check('지금 백업 → 새 폴더에 1개, 완료 표시', autos(usb).length === 1 && /백업했습니다/.test(p.text), autos(usb).join());
      // 4) 남길 수 2 → 세 번 더 백업해도 2개, 다른 파일은 그대로
      await setVal(`document.querySelector('.backup input[type=number]')`, '2'); await sleep(500);
      for (let i = 0; i < 3; i++) { await clickText('.backup button', '지금 백업'); await sleep(1300); }
      check('남길 수 2: 자동 백업 2개만, "내 백업.db"는 그대로', autos(usb).length === 2 && fs.existsSync(path.join(usb, '내 백업.db')), fs.readdirSync(usb).join());
      await sleep(600);
      const saved = JSON.parse(fs.readFileSync(path.join(UD, 'settings.json'), 'utf8')).settings.autoBackup;
      check('환경설정 파일에 저장 (폴더·남길 수)', saved.folder === usb && saved.keep === 2, JSON.stringify(saved));
      // 5) 못 쓰는 폴더 (파일 경로) → 실패 표시
      const bad = `${OUT}/폴더아님.txt`;
      fs.writeFileSync(bad, 'x');
      openQueue.push(bad);
      await clickText('.backup button', '폴더 바꾸기'); await sleep(700);
      await clickText('.backup button', '지금 백업'); await sleep(1300);
      p = await panel();
      check('못 쓰는 폴더 → 실패 표시 (알기 쉬운 이유, 한 번만)', /같은 이름의 파일이 있습니다/.test(p.text) && !/EEXIST/.test(p.text) && p.text.split('같은 이름의 파일이 있습니다').length === 2 && p.text.includes('이 폴더에 자동 백업이 없습니다'), p.text.slice(-200));
      await shot('02-backup-failed');
      openQueue.push(usb);
      await clickText('.backup button', '폴더 바꾸기'); await sleep(700);
      await closeModal();

      // 6) 도면 하나 더 + 현장 기본값 바꿈 → 처음 백업(도면 1개)으로 되살리기
      await menu('sample', 1200);
      await menu('save', 1500);
      check('보관함 도면 2개', countDrawings(path.join(UD, 'library.db')) === 2);
      openQueue.push(path.join(defDir, first[0]));
      box = { response: 0, checkboxChecked: false };
      await openBackupTab();
      await clickText('.backup button', '백업에서 되살리기');
      const t1 = await waitToast(/백업에서 되살렸습니다/);
      const det = String(lastBox?.detail ?? '');
      check('되살리기 확인: 도면 1개 · 지금 보관함 2개 · 따로 저장 안내 · 한국어 날짜', /도면 1개/.test(det) && /도면 2개/.test(det) && det.includes('wiring-vault-before-restore-') && /만든 때: 20\d\d\. /.test(det), det.replace(/\n/g, ' / '));
      await sleep(800);
      await prep();
      check('되살린 뒤: 보관함이 열리고 알림', /백업에서 되살렸습니다: 도면 1개/.test(t1) && (await js(`!!document.querySelector('.lib__table')`)), t1);
      const rows = await js(`document.querySelectorAll('.lib__table tbody tr[data-id]').length`);
      check('되살린 보관함: 도면 1개', rows === 1 && countDrawings(path.join(UD, 'library.db')) === 1, String(rows));
      const before = fs.readdirSync(usb).filter((n) => n.startsWith('wiring-vault-before-restore-'));
      check('되살리기 전 보관함(도면 2개)을 백업 폴더에 따로 남김', before.length === 1 && countDrawings(path.join(usb, before[0])) === 2, before.join());
      check('빈 도면으로 시작 (예전 보관함 도면이 남지 않게)', (await js(`document.querySelectorAll('.react-flow__node-device').length`)) === 0);
      await shot('03-restored');
      await js(`document.querySelector('.modal .icon-btn')?.click(); 0`); await sleep(400);

      // 7) 데이터 파일도 되살리기: 현장 기본값을 바꾼 뒤 → 그 전 백업(데이터 포함)으로
      await menu('settings', 900); await clickText('.settings__tabs button', '일반'); await sleep(500);
      await setVal(`[...document.querySelectorAll('.settings label.field')].find(l=>l.querySelector('span')?.innerText==='현장')?.querySelector('input')`, '백업 전 현장'); await sleep(900);
      await clickText('.settings__tabs button', '백업'); await sleep(600);
      await clickText('.backup button', '지금 백업'); await sleep(1500);
      const withSite = autos(usb).slice(-1)[0];
      await clickText('.settings__tabs button', '일반'); await sleep(400);
      await setVal(`[...document.querySelectorAll('.settings label.field')].find(l=>l.querySelector('span')?.innerText==='현장')?.querySelector('input')`, '바뀐 현장'); await sleep(900);
      await closeModal();
      openQueue.push(path.join(usb, withSite));
      box = { response: 0, checkboxChecked: true };
      win.webContents.send('menu', 'restoreBackup');
      const t2 = await waitToast(/백업에서 되살렸습니다/);
      check('파일 메뉴 → 되살리기: 데이터 파일 되살리기 선택 칸', !!lastBox?.checkboxLabel, lastBox?.checkboxLabel);
      await sleep(800);
      await prep();
      check('알림: 장비 라이브러리·환경설정 포함', /환경설정 포함/.test(t2), t2);
      await js(`document.querySelector('.modal .icon-btn')?.click(); 0`); await sleep(400);
      await menu('settings', 900); await clickText('.settings__tabs button', '일반'); await sleep(500);
      const site = await js(`[...document.querySelectorAll('.settings label.field')].find(l=>l.querySelector('span')?.innerText==='현장')?.querySelector('input')?.value`);
      check('환경설정도 백업 때 값으로 (현장 기본값)', site === '백업 전 현장', site);
      await closeModal();
      // 8) 되살리기 취소 → 그대로
      const n0 = countDrawings(path.join(UD, 'library.db'));
      openQueue.push(path.join(defDir, first[0]));
      box = { response: 1, checkboxChecked: false };
      await menu('restoreBackup', 1500);
      check('되살리기 취소 → 보관함 그대로', countDrawings(path.join(UD, 'library.db')) === n0);
      // 9) 보관함 파일이 아닌 것 고르면 오류
      fs.writeFileSync(`${OUT}/가짜.db`, '이건 보관함이 아님 '.repeat(50));
      openQueue.push(`${OUT}/가짜.db`);
      await menu('restoreBackup', 1500);
      const al = await js(`window.__alerts.join(' | ')`);
      check('보관함 백업이 아닌 파일 → 오류 안내', /보관함 백업 파일이 아닙니다|도면 보관함 백업이 아닙니다/.test(al), al);
      // 10) 끌 때 백업: 도면 저장(바뀜) → 끄기 → 새 자동 백업
      await menu('sample', 1200);
      await menu('save', 1500);
      const beforeQuit = autos(usb);
      await sleep(500);
      check('콘솔 오류 없음', errs.length === 0, errs.slice(0, 5).join(' | '));
      app.on('will-quit', () => {
        const after = autos(usb);
        out.push(`${after.length >= 1 && after.join() !== beforeQuit.join() ? 'PASS' : 'FAIL'} 끌 때 자동 백업 (바뀐 게 있으므로) — ${beforeQuit.join()} → ${after.join()}`);
        fs.writeFileSync(`${OUT}/result.txt`, out.join('\n') + '\n');
      });
    } catch (e) {
      check('스크립트 오류 없음', false, e.stack);
    }
    fs.writeFileSync(`${OUT}/result.txt`, out.join('\n') + '\n');
    finished = true;
    app.quit();
  });
});
require('../../../electron/main.cjs');
