/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
// v1.32 프로그램 안 사용 설명서: 도면 정보의 단추·도움말 메뉴(F1)로 창 열기, 스크립트 꺼짐,
// 장 링크 이동, 바깥 링크는 PC 기본 프로그램으로(창은 그대로), 영어 화면 → 영어 설명서, 인터넷 없이
const { app, BrowserWindow, Menu, shell } = require('electron');
const fs = require('fs');
const S = process.env.E2E_OUT || require('os').tmpdir() + '/wd-e2e', OUT = `${S}/e2e33-out`;
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
app.setPath('userData', `${OUT}/ud`);
app.commandLine.appendSwitch('log-net-log', `${OUT}/net.json`);
const PRO = process.env.WD_EDITION === 'pro';
const opened = [];
shell.openExternal = async (u) => { opened.push(u); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = []; const errs = [];
const check = (n, ok, d = '') => out.push(`${ok ? 'PASS' : 'FAIL'} ${n}${d ? ' — ' + String(d).replace(/\n/g, ' ') : ''}`);
let started = false, finished = false;
app.on('before-quit', (e) => { if (!finished) e.preventDefault(); });

/** 설명서 창 (주 창이 아닌 창) */
const manualWin = (main) => BrowserWindow.getAllWindows().find((w) => w !== main && !w.isDestroyed());
/** 페이지가 다 열릴 때까지 */
const loaded = (wc) => new Promise((r) => { if (!wc.isLoading()) return r(); wc.once('did-stop-loading', r); });
/** 스크립트가 꺼진 창이라 개발자 도구 규약(CDP)으로 DOM을 읽고 마우스를 누름 */
async function cdp(wc) {
  if (!wc.debugger.isAttached()) wc.debugger.attach('1.3');
  const send = (m, p) => wc.debugger.sendCommand(m, p);
  const root = async () => (await send('DOM.getDocument', { depth: 0 })).root.nodeId;
  return {
    text: async (sel) => {
      const { nodeId } = await send('DOM.querySelector', { nodeId: await root(), selector: sel });
      if (!nodeId) return null;
      const { outerHTML } = await send('DOM.getOuterHTML', { nodeId });
      return outerHTML.replace(/<[^>]+>/g, '').trim();
    },
    has: async (sel) => !!(await send('DOM.querySelector', { nodeId: await root(), selector: sel })).nodeId,
    click: async (sel) => {
      const { nodeId } = await send('DOM.querySelector', { nodeId: await root(), selector: sel });
      if (!nodeId) return false;
      await send('DOM.scrollIntoViewIfNeeded', { nodeId });
      const { model } = await send('DOM.getBoxModel', { nodeId });
      const q = model.content;
      const x = (q[0] + q[4]) / 2, y = (q[1] + q[5]) / 2;
      for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
      return true;
    },
  };
}

app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  win.setSize(1600, 1000);
  win.webContents.on('console-message', (_ev, level, msg) => { if (level >= 2 && !/ResizeObserver|Security|DevTools/.test(msg)) errs.push(msg.slice(0, 200)); });
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c);
    try {
      await sleep(2500);
      // 1) 도면 정보의 "사용 설명서 열기" 단추 (아무것도 고르지 않은 상태)
      const btn = await js(`(()=>{const b=document.querySelector('.manual-link');return b?b.innerText:null})()`);
      check('도면 정보에 "사용 설명서 열기 F1" 단추', /사용 설명서 열기/.test(btn || '') && /F1/.test(btn || ''), btn);
      await js(`document.querySelector('.manual-link').click(); 0`);
      for (let i = 0; i < 20 && !manualWin(win); i++) await sleep(200);
      let mw = manualWin(win);
      check('단추 → 설명서 창이 열림', !!mw);
      await loaded(mw.webContents); await sleep(500);
      let url = mw.webContents.getURL();
      check('한국어 화면 → 한국어 목차 (dist/manual/ko/index.html, 파일에서)', /^file:.*\/dist\/manual\/ko\/index\.html$/.test(url), url);
      check(`창 제목 = ${PRO ? 'Pro판 ' : ''}설명서 제목`, (PRO ? /장비 배선도 Pro 사용 설명서/ : /^장비 배선도 사용 설명서$/).test(mw.getTitle()), mw.getTitle());
      check('설명서 창에는 메뉴 막대 없음', !mw.isMenuBarVisible() || mw.getMenu?.() == null);
      const d = await cdp(mw.webContents);
      check('스크립트 꺼짐 (javascript:false)', mw.webContents.getLastWebPreferences().javascript === false);
      check('목차에 10개 장', (await d.text('.side ol'))?.split(/\n|(?=\d+\.)/).filter((s) => /^\d+\./.test(s.trim())).length >= 10, (await d.text('.side ol'))?.slice(0, 120));
      check(PRO ? 'Pro판: 11장 3D 설치도가 목차에 있음' : '공개판: Pro판 장(11장)은 없음', (await d.has('.side a[href="11-3d.html"]')) === PRO);
      check(PRO ? 'Pro판: 소스 빌드·MPL 글 없음' : '공개판: MPL 글 있음', /MPL-2\.0/.test((await d.text('main')) || '') === !PRO);
      check('그림이 보임 (첫 화면)', await d.has('img[src="images/01-main.png"]'));
      await mw.webContents.capturePage().then((im) => fs.writeFileSync(`${OUT}/01-index.png`, im.toPNG()));

      // 2) 장 링크 → 이 창 안에서 이동, 앵커 포함
      await d.click('.side a[href="07-vault.html"]');
      await sleep(400); await loaded(mw.webContents); await sleep(300);
      url = mw.webContents.getURL();
      check('목차 링크 → 7장으로 이동 (같은 창)', url.endsWith('/ko/07-vault.html') && manualWin(win) === mw, url);
      check('7장 제목', /도면 보관함과 프로젝트/.test((await d.text('h1')) || ''));
      await d.click('a[href="09-settings.html#백업-탭"], a[href="09-settings.html#%EB%B0%B1%EC%97%85-%ED%83%AD"]');
      await sleep(400); await loaded(mw.webContents); await sleep(300);
      url = decodeURIComponent(mw.webContents.getURL());
      check('앵커 링크 → 9장 #백업-탭', url.endsWith('/ko/09-settings.html#백업-탭'), url);
      await mw.webContents.capturePage().then((im) => fs.writeFileSync(`${OUT}/02-settings.png`, im.toPNG()));

      // 3) 바깥 링크 → openExternal, 창은 그대로
      await d.click('.side a[href="10-reference.html"]');
      await sleep(400); await loaded(mw.webContents); await sleep(300);
      const before = mw.webContents.getURL();
      // 공개판: GitHub Issues, Pro판: 문의 메일
      const ext = PRO ? 'mailto:littlemadoros@makerjeju.com' : 'https://github.com/littlemadoros/Wiring-Diagram-OOS/issues';
      await d.click(`main a[href^="${ext}"]`);
      await sleep(800);
      check(`바깥 링크 → PC 기본 프로그램으로 (openExternal, ${PRO ? '메일' : 'GitHub'})`, opened.some((u) => u.startsWith(ext)), opened.join());
      check('바깥 링크를 눌러도 설명서 창은 그 자리', mw.webContents.getURL() === before, mw.webContents.getURL());
      check('저장소 전용 글(그림 다시 찍기)은 프로그램 안 설명서에 없음', !(await d.has('#설명서-그림-다시-찍기')) && !/manual-shots/.test((await d.text('main')) || ''));

      // 4) 언어 링크 → 영어 같은 장
      await d.click('.langs a[hreflang="en"]');
      await sleep(400); await loaded(mw.webContents); await sleep(300);
      url = mw.webContents.getURL();
      check('English 링크 → 영어 10장', url.endsWith('/en/10-reference.html'), url);
      check('영어 10장 제목', /Reference/.test((await d.text('h1')) || ''));

      // 5) 다시 열면 창 하나를 다시 씀 (도움말 메뉴, F1)
      const item = Menu.getApplicationMenu().items.flatMap((m) => m.submenu?.items || []).find((i) => i.accelerator === 'F1');
      check('도움말 메뉴에 "사용 설명서" (F1)', !!item && item.label === '사용 설명서', item?.label);
      item.click();
      await sleep(500); await loaded(mw.webContents); await sleep(300);
      check('메뉴 → 같은 창에서 목차로 (창이 하나만)', BrowserWindow.getAllWindows().length === 2 && mw.webContents.getURL().endsWith('/ko/index.html'), mw.webContents.getURL());

      // 6) 영어 화면 → 메뉴 이름·설명서 모두 영어
      await js(`window.wiringApi.setLanguage('en')`); await sleep(500);
      const item2 = Menu.getApplicationMenu().items.flatMap((m) => m.submenu?.items || []).find((i) => i.accelerator === 'F1');
      check('영어 메뉴: "User manual"', item2?.label === 'User manual', item2?.label);
      mw.close(); await sleep(500);
      item2.click();
      for (let i = 0; i < 20 && !manualWin(win); i++) await sleep(200);
      mw = manualWin(win);
      await loaded(mw.webContents); await sleep(400);
      url = mw.webContents.getURL();
      check('닫은 뒤 다시 열기 → 새 창, 영어 목차', !!mw && url.endsWith('/en/index.html'), url);
      const d2 = await cdp(mw.webContents);
      check('영어 목차 제목', /Wiring Diagram User Manual/.test((await d2.text('h1')) || ''));
      check('영어 그림 (영어 화면을 찍은 것)', await d2.has('img[src="images/01-main.png"]'));
      await mw.webContents.capturePage().then((im) => fs.writeFileSync(`${OUT}/03-en.png`, im.toPNG()));

      // 7) 주 창을 닫으면 설명서 창도 닫힘
      await js(`window.wiringApi.setLanguage('ko')`);
      check('콘솔 오류 없음', errs.length === 0, errs.slice(0, 5).join(' | '));
      const mwRef = mw;
      win.destroy(); await sleep(800);
      check('주 창을 닫으면 설명서 창도 닫힘', mwRef.isDestroyed(), BrowserWindow.getAllWindows().length);
    } catch (e) {
      check('스크립트 오류 없음', false, e.stack);
    }
    fs.writeFileSync(`${OUT}/result.txt`, out.join('\n') + '\n');
    finished = true;
    app.on('will-quit', () => {
      // 인터넷 없이: 바깥 주소로 나간 요청이 없어야 함
      try {
        const net = fs.readFileSync(`${OUT}/net.json`, 'utf8');
        const hosts = [...new Set([...net.matchAll(/"url":"(https?:\/\/[^/"]+)/g)].map((m) => m[1]))].filter((h) => !/localhost|127\.0\.0\.1/.test(h));
        out.push(`${hosts.length === 0 ? 'PASS' : 'FAIL'} 바깥으로 나간 요청 없음${hosts.length ? ' — ' + hosts.join() : ''}`);
      } catch (e) { out.push(`FAIL 네트워크 기록 읽기 — ${e.message}`); }
      fs.writeFileSync(`${OUT}/result.txt`, out.join('\n') + '\n');
    });
    app.quit();
  });
});
require('../../../electron/main.cjs');
