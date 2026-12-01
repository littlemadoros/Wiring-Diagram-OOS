/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
const { app, dialog } = require('electron');
const fs = require('fs');
const S = process.env.E2E_OUT || require('os').tmpdir() + '/wd-e2e', F = require('path').join(__dirname, '..', 'fixtures'), OUT = `${S}/e2e8-out`;
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
app.setPath('userData', `${OUT}/ud`);
const saveQueue = [];
dialog.showSaveDialog = async () => { const p = saveQueue.shift(); return p ? { canceled: false, filePath: p } : { canceled: true }; };
dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [`${F}/a.png`] });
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
    const mouse = (type, x, y) => win.webContents.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1 });
    const drag = async (a, b, steps = 15) => { mouse('mouseDown', a.x, a.y); for (let i = 1; i <= steps; i++) { mouse('mouseMove', a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps); await sleep(20); } mouse('mouseUp', b.x, b.y); await sleep(400); };
    const notes = () => js(`[...document.querySelectorAll('.react-flow__node-note')].map(e=>({id:e.dataset.id,z:e.style.zIndex,cls:e.firstElementChild.className,txt:e.innerText,r:(()=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height}})()}))`);
    const addKind = async (sel) => { await clickText('header button', '주석'); await sleep(250); const ok = await js(`(()=>{const b=document.querySelector('.note-menu ${sel}');if(!b)return false;b.click();return true})()`); await sleep(500); return ok; };
    const setText = (sel, v) => js(`(()=>{const i=document.querySelector(${JSON.stringify(sel)});if(!i)return 0;const proto=i.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(i,${JSON.stringify(v)});i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`);
    try {
      await sleep(3000);
      await clickText('.tabs button', '장비'); await sleep(300);
      const devRows0 = await js(`document.querySelectorAll('.cables table tbody tr').length`);
      // 1) 글상자
      check('주석 메뉴 → 글상자', await addKind('[data-kind="text"]'));
      let ns = await notes();
      check('글상자 노드 생성, 속성 창은 주석', ns.length === 1 && (await js(`document.querySelector('.note-form .panel-title')?.innerText`))?.includes('글상자'), JSON.stringify(ns));
      await setText('.note-form textarea', '점검 순서:\n1. 차단기 OFF\n2. 잠금 장치 확인 후 작업');
      await sleep(400);
      ns = await notes();
      check('글 입력이 도면에 바로 표시 (여러 줄)', ns[0].txt.includes('차단기 OFF') && ns[0].txt.includes('잠금'), ns[0].txt);
      // 2) 끌어 옮기기
      const r0 = ns[0].r;
      await drag({ x: r0.x + 20, y: r0.y + 10 }, { x: r0.x + 220, y: r0.y - 150 });
      ns = await notes();
      check('글상자 끌어 옮기기', Math.abs(ns[0].r.x - r0.x - 200) < 25 && Math.abs(ns[0].r.y - r0.y + 150) < 25, `${JSON.stringify(r0)} → ${JSON.stringify(ns[0].r)}`);
      // 3) 크기 바꾸기 (오른쪽 아래 모서리)
      const hd = await js(`(()=>{const e=document.querySelector('.react-flow__node-note.selected .react-flow__resize-control.bottom.right');if(!e)return null;const b=e.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()`);
      const w0 = ns[0].r.w;
      if (hd) await drag(hd, { x: hd.x + 120, y: hd.y + 40 });
      ns = await notes();
      check('모서리 끌어 크기 바꾸기', !!hd && ns[0].r.w > w0 + 80, `${w0} → ${ns[0].r.w}`);
      // 4) 기호(감전) — 앞 겹
      check('기호 메뉴 → 감전 주의', await addKind('[data-symbol="shock"]'));
      ns = await notes();
      const sym = ns.find((n) => n.cls.includes('note--symbol'));
      check('기호 노드: SVG 그림 + 선택 중 맨 위', !!sym && sym.z === '1005' && (await js(`!!document.querySelector('.react-flow__node-note .note--symbol svg path')`)), JSON.stringify(sym));
      // 5) 화살표 45°
      await addKind('[data-kind="arrow"]');
      await clickText('.note-form button', '45'); await sleep(300);
      const rot = await js(`document.querySelector('.react-flow__node-note.selected .note--arrow g')?.getAttribute('transform')`);
      check('화살표 각도 45°', rot?.includes('rotate(45'), rot);
      // 6) 사각형은 장비 뒤 (z -1)
      await addKind('[data-kind="rect"]');
      ns = await notes();
      await addKind('[data-kind="line"]');
      ns = await notes();
      const rect = ns.find((n) => n.cls.includes('note--rect'));
      const symZ = ns.find((n) => n.cls.includes('note--symbol'))?.z;
      check('선택 해제 후: 사각형은 장비 뒤(-1), 기호는 앞(5)', rect?.z === '-1' && symZ === '5', `${rect?.z} ${symZ}`);
      // 7) 말풍선 꼬리 + 채우기
      await addKind('[data-kind="callout"]');
      await js(`(()=>{const s=[...document.querySelectorAll('.note-form label')].find(l=>l.innerText.includes('꼬리'))?.querySelector('select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,'left');s.dispatchEvent(new Event('change',{bubbles:true}));return 1})()`);
      await sleep(300);
      const pad = await js(`getComputedStyle(document.querySelector('.react-flow__node-note.selected .note__text')).paddingLeft`);
      check('말풍선 꼬리 왼쪽', pad === '16px', pad);
      // 8) 그림
      await addKind('[data-kind="image"]');
      const img = await js(`document.querySelector('.react-flow__node-note.selected .note--image img')?.src?.slice(0,22)`);
      check('그림 주석 (파일 선택 → 축소)', img?.startsWith('data:image/'), img);
      await shot('notes');
      // 9) 장비 목록·전기 점검 영향 없음
      await clickText('.tabs button', '장비'); await sleep(300);
      const devRows1 = await js(`document.querySelectorAll('.cables table tbody tr').length`);
      check('장비 목록 행 수 그대로', devRows1 === devRows0, `${devRows0} → ${devRows1}`);
      // 10) 지우기 (Delete) → 실행 취소
      const n0 = (await notes()).length;
      win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Delete' }); win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Delete' });
      await sleep(500);
      const n1 = (await notes()).length;
      check('Delete 키로 주석 삭제', n1 === n0 - 1, `${n0} → ${n1}`);
      win.webContents.send('menu', 'undo'); await sleep(700);
      const n2 = (await notes()).length;
      check('실행 취소로 되살아남', n2 === n0, `${n2}`);
      // 11) SVG 내보내기
      const svg = `${OUT}/out.svg`; saveQueue.push(svg);
      win.webContents.send('menu', 'exportSvg'); await sleep(2500);
      const sv = fs.existsSync(svg) ? fs.readFileSync(svg, 'utf8') : '';
      check('SVG: 주석 도형(중첩 svg)·여러 줄 글', sv.includes('<svg x=') && sv.includes('차단기 OFF') && sv.includes('잠금 장치') && sv.includes('<image'), `${sv.length}B`);
      check('SVG: 줄마다 따로 (1·2번 줄 다른 y)', (() => { const m = [...sv.matchAll(/<text x="[\d.-]+" y="([\d.-]+)"[^>]*>([^<]*)<\/text>/g)]; const a = m.find((x) => x[2].includes('차단기')); const b = m.find((x) => x[2].includes('잠금')); return a && b && a[1] !== b[1]; })());
      // 12) PNG
      const png = `${OUT}/out.png`; saveQueue.push(png);
      win.webContents.send('menu', 'exportPng'); await sleep(3000);
      check('PNG 저장', fs.existsSync(png) && fs.statSync(png).size > 10000);
      // 13) 파일로 저장 → 다시 열어 확인
      const wdg = `${OUT}/notes.wdg`; saveQueue.push(wdg);
      win.webContents.send('menu', 'saveAs'); await sleep(1500);
      const doc = fs.existsSync(wdg) ? JSON.parse(fs.readFileSync(wdg, 'utf8')) : null;
      check('.wdg v7 에 주석 7개 저장 (그림 포함)', doc?.version === 8 && doc.notes.length === 7 && doc.notes.some((n) => n.kind === 'image' && n.image.startsWith('data:image')), doc && `${doc.version} ${doc.notes.length}`);
      // 14) 보관함 저장 → 다시 열기
      win.webContents.send('menu', 'save'); await sleep(1500);
      const lib = await js(`window.wiringApi.library.list().then(l=>l[0])`);
      const got = lib ? await js(`window.wiringApi.library.get(${JSON.stringify(lib.id)}).then(r=>{const d=JSON.parse(r.content);return {n:d.notes.length,img:d.notes.find(x=>x.kind==='image')?.image?.slice(0,11)}})`) : null;
      check('보관함 저장·불러오기 (주석 그림 복원)', got?.n === 7 && got.img === 'data:image/', JSON.stringify(got));
      // 15) PDF
      const pdf = `${OUT}/out.pdf`; saveQueue.push(pdf);
      win.webContents.send('menu', 'exportPdf'); await sleep(12000);
      check('PDF 저장', fs.existsSync(pdf));
      await shot('final');
    } catch (e) { check('스크립트 오류 없음', false, String(e.stack || e)); }
    check('콘솔 오류 없음', errs.length === 0, errs.join(' | '));
    fs.writeFileSync(`${OUT}/result.txt`, out.join('\n'));
    finished = true; app.exit(0);
  });
});
require(require('path').join(__dirname, '../../../electron/main.cjs'));
