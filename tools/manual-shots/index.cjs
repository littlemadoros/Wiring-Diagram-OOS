/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
// 사용 설명서 화면 캡처 (docs/manual/images, 영어: docs/manual/en/images)
//   npx vite build
//   xvfb-run -a -s "-screen 0 1920x1200x24" npx electron --no-sandbox tools/manual-shots
//   SHOTS_LANG=en xvfb-run … (영어 화면 + 예제 도면 이름을 영어로 바꾼 사본)
// SHOTS_OUT 로 저장 폴더를 바꿀 수 있음. 저장 대화상자는 가짜로 대체.
const { app, dialog } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const LANG = process.env.SHOTS_LANG === 'en' ? 'en' : 'ko';
const OUT = process.env.SHOTS_OUT || path.join(ROOT, LANG === 'en' ? 'docs/manual/en/images' : 'docs/manual/images');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'wd-shots-'));
fs.mkdirSync(OUT, { recursive: true });
app.setPath('userData', path.join(TMP, 'ud'));
// 화면 글자: 영어면 프로그램의 영어 카탈로그로
const EN = require(path.join(ROOT, 'src/i18n/en.json'));
const T = (ko) => (LANG === 'en' ? EN[ko] ?? ko : ko);
// 예제 도면: 영어면 이름·위치·메모를 영어로 바꾼 사본 (분류 값은 프로그램이 화면에서 번역하므로 그대로)
const NAMES = require('./en-names.json');
function exampleDoc(file) {
  if (LANG !== 'en') return file;
  const tr = (v, key) => (key === 'category' ? v : typeof v === 'string' ? NAMES[v] ?? v : Array.isArray(v) ? v.map((x) => tr(x)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, tr(x, k)])) : v);
  const out = path.join(TMP, path.basename(file));
  fs.writeFileSync(out, JSON.stringify(tr(JSON.parse(fs.readFileSync(file, 'utf8')))));
  return out;
}
if (LANG === 'en') {
  fs.mkdirSync(path.join(TMP, 'ud'), { recursive: true });
  fs.writeFileSync(path.join(TMP, 'ud', 'settings.json'), JSON.stringify({ kind: 'wiring-diagram-settings', version: 1, settings: { language: 'en' } }));
}

const saveQueue = [];
let openQueue = [];
dialog.showSaveDialog = async () => { const p = saveQueue.shift(); return p ? { canceled: false, filePath: p } : { canceled: true }; };
dialog.showOpenDialog = async () => { const p = openQueue.shift(); return p ? { canceled: false, filePaths: [p] } : { canceled: true, filePaths: [] }; };
dialog.showMessageBox = async () => ({ response: 1 });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let started = false, finished = false;
app.on('before-quit', (e) => { if (!finished) e.preventDefault(); });
app.on('window-all-closed', () => {});
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  win.setSize(1600, 1000);
  const ready = (fn) => win.webContents.once('did-finish-load', fn);
  // 영어: 화면 언어(브라우저 저장소)를 영어로 하고 다시 불러온 뒤 시작
  if (LANG === 'en') ready(async () => { await win.webContents.executeJavaScript(`localStorage.setItem('wiring-diagram:lang','en'); 0`); ready(run); win.webContents.reload(); });
  else ready(run);
  async function run() {
    const js = (c) => win.webContents.executeJavaScript(c);
    const log = (m) => process.stdout.write(m + '\n');
    /** 화면 찍기. crop = 요소 선택자(그 요소 둘레만) 또는 {x,y,width,height} */
    const shot = async (name, crop, pad = 8) => {
      let rect;
      if (typeof crop === 'string') {
        rect = await js(`(()=>{const e=document.querySelector(${JSON.stringify(crop)});if(!e)return null;const b=e.getBoundingClientRect();return {x:Math.max(0,Math.floor(b.x-${pad})),y:Math.max(0,Math.floor(b.y-${pad})),width:Math.ceil(b.width+${pad * 2}),height:Math.ceil(b.height+${pad * 2})}})()`);
        if (!rect) log(`! ${name}: ${crop} 없음 → 전체 화면`);
      } else rect = crop;
      const img = await win.webContents.capturePage(rect || undefined);
      fs.writeFileSync(path.join(OUT, `${name}.png`), img.toPNG());
      log(`= ${name}`);
    };
    const mouse = (type, x, y, n = 1) => win.webContents.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: 'left', clickCount: n });
    const click = async (p, wait = 400) => { mouse('mouseDown', p.x, p.y); await sleep(40); mouse('mouseUp', p.x, p.y); await sleep(wait); };
    const center = (sel) => js(`(()=>{const e=${sel};if(!e)return null;const b=e.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()`);
    const menu = async (cmd, wait = 800) => { win.webContents.send('menu', cmd); await sleep(wait); };
    const fit = async () => { await js(`document.querySelector('.react-flow__controls-fitview')?.click(); 0`); await sleep(700); };
    const esc = async () => { win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' }); win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' }); await sleep(400); };
    const closeModal = async () => { await js(`(()=>{const m=document.querySelector('.modal-backdrop');if(!m)return 0;const b=[...m.querySelectorAll('button')].find(b=>/^(닫기|취소|×|✕|Close|Cancel)$/.test(b.innerText.trim())||/^(닫기|Close)$/.test(b.getAttribute('aria-label')||''));if(b)b.click();return 1})()`); await sleep(400); if (await js(`!!document.querySelector('.modal-backdrop')`)) await esc(); };
    const byText = (sel, text) => `[...document.querySelectorAll(${JSON.stringify(sel)})].find(e=>e.innerText.trim().startsWith(${JSON.stringify(text)}))`;
    const clickText = async (sel, text, wait = 600) => { const ok = await js(`(()=>{const e=${byText(sel, text)};if(!e)return false;e.click();return true})()`); if (!ok) log(`! 없음: ${sel} "${text}"`); await sleep(wait); return ok; };
    const openDoc = async (file) => { openQueue = [exampleDoc(file)]; await menu('open', 300); if (await js(`!!document.querySelector('.modal-backdrop')`)) { await clickText('.modal-backdrop button', T('.wdg 파일 열기…').replace('…', ''), 1500); } await sleep(1500); };
    const tab = async (name) => { await js(`[...document.querySelectorAll('.pagetab')].find(t=>t.innerText.includes(${JSON.stringify(name)}))?.querySelector('button')?.click(); 0`); await sleep(700); await fit(); };

    try {
      await sleep(4000);
      await js(`window.confirm = () => true; 0`);
      // 영어: 처음 불러올 때 남은 한국어 예제가 복구되지 않게 예제 도면을 새로 엶
      if (LANG === 'en') await menu('sample', 2000);

      // 1. 첫 화면 (예제 도면)
      await fit();
      await shot('01-main');
      await shot('01-toolbar', 'header', 0);

      // 2. 장비 빠른 추가 (Ctrl+K)
      await menu('quickAdd', 600);
      await js(`(()=>{const i=document.querySelector('.modal-backdrop input, .quickadd input, input[type=search]');if(!i)return 0;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'HDMI');i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`);
      await sleep(500);
      await shot('02-quickadd');
      await esc();

      // 3. 장비 선택 → 속성, 신호 경로 강조
      log('장비: ' + (await js(`[...document.querySelectorAll('.device__name')].map(e=>e.innerText).join('|')`)));
      const dev = await center(`[...document.querySelectorAll('.device__name')].find(e=>/^(매트릭스|Matrix)/.test(e.innerText))`);
      if (dev) { await click(dev, 300); await click(dev, 800); }
      log('선택: ' + (await js(`document.querySelectorAll('.react-flow__node.selected').length`)) + ' ' + JSON.stringify(dev));
      await shot('03-device-selected');
      await shot('03-device-props', '.props', 0);
      // 포트 상세 (⋯)
      await js(`(()=>{const b=[...document.querySelectorAll('.props button')].find(b=>b.innerText.trim()==='⋯');if(b)b.click();return !!b})()`); await sleep(600);
      await shot('04-port-detail', '.props', 0);

      // 4. 케이블 선택
      await esc();
      const lbl = await center(`[...document.querySelectorAll('.react-flow__edge-text, .edge-label, .react-flow__edgelabel-renderer *')].find(e=>/^C-003/.test(e.textContent.trim()))`);
      if (lbl) await click(lbl, 800); else log('! 케이블 라벨 없음');
      await shot('05-cable-props', '.props', 0);
      await esc();

      // 5. 하단 목록
      await shot('06-bottom', '.cables', 0);

      // 6. 랙 구성도
      await menu('viewRack', 1200);
      await shot('07-rack');
      await menu('viewDiagram', 1000);

      // 7. 저장 → 보관함, 버전 기록
      await menu('save', 1500);
      await menu('library', 1500);
      await shot('08-vault', '.modal-backdrop > *', 0);
      await closeModal();
      await menu('versions', 1200);
      await shot('09-versions', '.modal-backdrop > *', 0);
      await closeModal();

      // 8. 리비전 발행
      await menu('revisions', 1000);
      await shot('10-revisions', '.modal-backdrop > *', 0);
      await closeModal();

      // 9. 장비 라이브러리, 장비 등록, 커넥터, 라이브러리 묶음
      await menu('specs', 1200);
      await shot('11-library', '.modal-backdrop > *', 0);
      await closeModal();
      await menu('registerDevice', 1000);
      await shot('12-register', '.modal-backdrop > *', 0);
      await closeModal();
      await menu('connectors', 1000);
      await shot('13-connectors', '.modal-backdrop > *', 0);
      await closeModal();
      await menu('libraryBundle', 1000);
      await shot('14-bundle', '.modal-backdrop > *', 0);
      await closeModal();

      // 10. 환경설정 (장비 목록, 일반)
      await menu('settings', 1000);
      await shot('15-settings-devices', '.modal-backdrop > *', 0);
      await clickText('.settings__tabs button', T('일반'), 600);
      await shot('16-settings-general', '.modal-backdrop > *', 0);
      await clickText('.settings__tabs button', T('백업'), 600);
      await clickText('.backup button', T('지금 백업'), 1500);
      await shot('25-settings-backup', '.modal-backdrop > *', 0);
      await closeModal();

      // 11. 배경·주석 메뉴
      await clickText('header button', LANG === 'en' ? 'Background' : '배경', 500);
      await shot('17-bg-menu', '.bg-menu', 6);
      await esc(); await js(`document.body.click(); 0`); await sleep(300);
      await clickText('header button', LANG === 'en' ? 'Notes' : '주석', 500);
      await shot('18-note-menu', '.note-menu, .notes-menu, .menu-pop, [role=menu]', 6);
      await esc(); await js(`document.body.click(); 0`); await sleep(300);

      // 12. 카지노·KVM 예제: 여러 페이지, 도면 간 연결, 전원·점검, 장비 표시
      await openDoc(path.join(ROOT, 'tests/e2e/e2e13/casino-kvm.wdg'));
      await tab(LANG === 'en' ? 'Control room KVM' : '운영실 KVM');
      await shot('19-kvm');
      await tab(LANG === 'en' ? 'Baccarat table' : '바카라 테이블');
      await clickText('.cables button, .cables [role=tab]', T('전원·점검'), 600);
      await shot('21-check', '.cables', 0);
      await clickText('.cables button, .cables [role=tab]', T('케이블 목록'), 300);
      await clickText('button', T('아이콘'), 800); await fit();
      await shot('22-icon-mode');
      await clickText('button', T('전체'), 800);

      // 13. CSV로 도면 만들기 결과
      openQueue = [LANG === 'en' ? path.join(ROOT, 'cable-list-example.csv') : path.join(ROOT, '케이블목록-예시.csv')];
      await menu('importCsv', 3000);
      await fit();
      await shot('23-csv');

      // 14. PDF 출력 → 첫 쪽(도면)·넷째 쪽(케이블 목록) 그림. pdftoppm(poppler-utils) 이 있을 때만
      await openDoc(path.join(ROOT, 'tests/e2e/e2e13/casino-kvm.wdg'));
      const pdf = path.join(TMP, 'sample.pdf');
      saveQueue.push(pdf);
      await menu('exportPdf', 6000);
      for (const n of [1, 4]) {
        const r = require('child_process').spawnSync('pdftoppm', ['-r', '60', '-png', '-singlefile', '-f', String(n), '-l', String(n), pdf, path.join(OUT, `pdfpage-${n}`)]);
        log(r.status === 0 ? `= pdfpage-${n}` : `! pdfpage-${n}: pdftoppm 없음 또는 실패`);
      }
    } catch (e) {
      log('스크립트 오류: ' + (e.stack || e));
    }
    finished = true;
    fs.rmSync(TMP, { recursive: true, force: true });
    app.exit(0);
  }
});
require(path.join(ROOT, 'electron/main.cjs'));
