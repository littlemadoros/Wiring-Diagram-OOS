/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
// Electron 메인 프로세스: 창, 메뉴, 파일 대화상자, 저장 확인
const { app, BrowserWindow, Menu, dialog, ipcMain, shell, clipboard, nativeImage, nativeTheme } = require('electron');

// 3D 설치도: 그래픽 카드를 못 쓰는 PC(드라이버 차단·원격 데스크톱·가상 PC)에서도
// 소프트웨어 렌더링(SwiftShader)으로 WebGL이 돌게 함. 이 프로그램은 자기 화면만 띄우므로 안전
app.commandLine.appendSwitch('enable-unsafe-swiftshader');

/** 문의 메일 */
const CONTACT = 'littlemadoros@makerjeju.com';
const path = require('node:path');
const fs0 = require('node:fs');
const { pathToFileURL } = require('node:url');

// 공개판 (3D 설치도는 Pro판)

// 일반판과 Pro판은 같은 데이터 폴더를 씀 (보관함·내 장비·규격·설정이 그대로 이어짐)
// 예전 판(v1.17 이하)이 쓰던 "장비 배선도" 폴더
// (시험 등에서 이미 다른 폴더로 바꿨으면 그대로 둠)
if (app.getPath('userData') === path.join(app.getPath('appData'), app.getName())) {
  app.setPath('userData', path.join(app.getPath('appData'), '장비 배선도'));
}
const fs = require('node:fs/promises');
const os = require('node:os');

// ── 다국어 (v1.28): 화면과 같은 카탈로그(src/i18n/<언어>.json), 키는 한국어 원문 ──
const CATALOGS = {};
for (const l of ['en']) {
  try {
    CATALOGS[l] = require(`../src/i18n/${l}.json`);
  } catch {
    /* 없으면 한국어 */
  }
}
let LANG = null;
/** 언어: 환경설정(settings.json)의 language. 처음 쓸 때 읽고, 화면에서 바꾸면 set-language 로 바뀜 */
function lang() {
  if (LANG) return LANG;
  LANG = 'ko';
  try {
    const raw = JSON.parse(require('node:fs').readFileSync(path.join(app.getPath('userData'), 'settings.json'), 'utf8'));
    const v = (raw && (raw.settings || raw).language) || 'ko';
    if (v === 'ko' || CATALOGS[v]) LANG = v;
  } catch {
    /* 기본 한국어 */
  }
  return LANG;
}
function T(ko, vars) {
  const c = CATALOGS[lang()];
  const s = (c && c[ko]) || ko;
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k] ?? '') : m)) : s;
}
const appName = () => T('장비 배선도');

const DEV_URL = process.env.VITE_DEV_SERVER_URL;
const diagramFilters = () => [
  { name: T('배선도 파일'), extensions: ['wdg', 'json'] },
  { name: T('모든 파일'), extensions: ['*'] },
];

let win = null;
let dirty = false;
let forceClose = false;
let pendingFile = findFileArg(process.argv); // 탐색기에서 .wdg 더블클릭으로 실행된 경우

function findFileArg(argv) {
  return argv.slice(1).find((a) => !a.startsWith('-') && /\.(wdg|json)$/i.test(a) && !a.endsWith('package.json')) ?? null;
}

// 렌더러가 덮어쓸 수 있는 경로: 사용자가 대화상자에서 고르거나 연 파일만
const approved = new Set();
const approve = (p) => p && approved.add(path.resolve(p));

async function readDiagram(filePath) {
  const content = await fs.readFile(filePath, 'utf8');
  approve(filePath);
  return { path: filePath, name: path.basename(filePath), content };
}

/** 파일 오류 → 한글 설명 */
function fileError(err, target) {
  const name = target ? path.basename(target) : T('파일');
  const map = {
    EACCES: T('\'{0}\'에 쓸 권한이 없습니다. 다른 폴더에 저장하세요.', { 0: name }),
    EPERM: T('\'{0}\'을(를) 바꿀 수 없습니다. 다른 프로그램이 파일을 열고 있거나 읽기 전용입니다.', { 0: name }),
    EBUSY: T('\'{0}\'을(를) 다른 프로그램이 사용 중입니다.', { 0: name }),
    ENOSPC: T('디스크 공간이 부족합니다.'),
    ENOENT: T('\'{0}\'의 폴더를 찾을 수 없습니다. USB나 네트워크 드라이브가 빠졌는지 확인하세요.', { 0: name }),
    EROFS: T('읽기 전용 드라이브입니다.'),
  };
  return new Error(map[err && err.code] || `${name}: ${err && err.message}`);
}

/** 임시 파일에 쓴 뒤 교체 → 저장 중 오류가 나도 기존 파일이 깨지지 않음 */
let tmpSeq = 0;
async function writeAtomic(target, data, encoding) {
  // 같은 파일을 빠르게 연달아 저장해도 임시 파일이 겹치지 않게 (겹치면 rename이 ENOENT로 실패)
  const tmp = `${target}.${process.pid}.${++tmpSeq}.tmp`;
  try {
    await fs.writeFile(tmp, data, encoding);
    await fs.rename(tmp, target);
  } catch (err) {
    await fs.unlink(tmp).catch(() => {});
    throw fileError(err, target);
  }
}

// ── 바깥(인터넷) 접속 없음: 맞춤법 사전을 Google 서버에서 받지 않게 ──
// 창마다 spellcheck: false 로는 막히지 않고, 세션의 사전 언어 목록을 비워야 받지 않음
app.on('session-created', (s) => {
  try {
    s.setSpellCheckerLanguages([]);
    s.setSpellCheckerEnabled(false);
  } catch {
    /* macOS 등 사전을 받지 않는 OS */
  }
});

// ── 단일 인스턴스: 이미 실행 중이면 기존 창에서 파일 열기 ──
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', async (_e, argv) => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
    const f = findFileArg(argv);
    if (f) win.webContents.send('open-file', await readDiagram(f).catch(() => null));
  });
  app.whenReady().then(createWindow);
}

app.on('window-all-closed', () => app.quit());

function send(cmd) {
  win?.webContents.send('menu', cmd);
}

function buildMenu() {
  const template = [
    {
      label: T('파일(&F)'),
      submenu: [
        { label: T('새 도면'), accelerator: 'CmdOrCtrl+N', click: () => send('new') },
        { label: T('도면 보관함...'), accelerator: 'CmdOrCtrl+O', click: () => send('library') },
        { label: T('파일 열기(.wdg)...'), accelerator: 'CmdOrCtrl+Shift+O', click: () => send('open') },
        { type: 'separator' },
        { label: T('저장 (보관함에 새 버전)'), accelerator: 'CmdOrCtrl+S', click: () => send('save') },
        { label: T('메모를 남기고 버전 저장...'), accelerator: 'CmdOrCtrl+Alt+S', click: () => send('saveVersion') },
        { label: T('버전 기록...'), accelerator: 'CmdOrCtrl+H', click: () => send('versions') },
        { label: T('리비전 발행·기록...'), accelerator: 'CmdOrCtrl+Shift+R', click: () => send('revisions') },
        { label: T('파일로 내보내기(.wdg)...'), accelerator: 'CmdOrCtrl+Shift+S', click: () => send('saveAs') },
        { label: T('보관함 백업...'), click: () => send('libraryBackup') },
        { label: T('백업에서 되살리기...'), click: () => send('restoreBackup') },
        { type: 'separator' },
        { label: T('케이블 목록 CSV로 도면 만들기...'), click: () => send('importCsv') },
        { type: 'separator' },
        { label: T('PNG 이미지로 내보내기...'), accelerator: 'CmdOrCtrl+E', click: () => send('exportPng') },
        { label: T('SVG(벡터)로 내보내기...'), click: () => send('exportSvg') },
        { label: T('DXF(AutoCAD)로 내보내기...'), click: () => send('exportDxf') },
        { label: T('PDF로 내보내기 (표제란 + 케이블 목록)...'), accelerator: 'CmdOrCtrl+P', click: () => send('exportPdf') },
        { label: T('케이블 목록 CSV 내보내기...'), click: () => send('exportCsv') },
        { type: 'separator' },
        { label: T('커넥터 라이브러리...'), click: () => send('connectors') },
        { label: T('장비 라이브러리 묶음 내보내기·가져오기(.wdlib)...'), click: () => send('libraryBundle') },
        { label: T('환경설정...'), accelerator: 'CmdOrCtrl+,', click: () => send('settings') },
        { label: T('장비 등록...'), click: () => send('registerDevice') },
        { label: T('장비 라이브러리 (기종·분류·구매·단종)...'), click: () => send('specs') },
        { label: T('선 번호 자동 부여...'), click: () => send('wireNumbers') },
        { type: 'separator' },
        { label: T('샘플 도면 열기'), click: () => send('sample') },
        { type: 'separator' },
        { label: T('종료'), role: 'quit' },
      ],
    },
    {
      label: T('편집(&E)'),
      submenu: [
        // registerAccelerator:false → 단축키는 화면(React)이 직접 처리.
        // 입력칸에서는 글자 편집, 캔버스에서는 장비 편집으로 동작하게 하기 위함
        { label: T('실행 취소'), accelerator: 'CmdOrCtrl+Z', registerAccelerator: false, click: () => send('undo') },
        { label: T('다시 실행'), accelerator: 'CmdOrCtrl+Y', registerAccelerator: false, click: () => send('redo') },
        { type: 'separator' },
        { label: T('잘라내기'), accelerator: 'CmdOrCtrl+X', registerAccelerator: false, click: () => send('cut') },
        { label: T('복사'), accelerator: 'CmdOrCtrl+C', registerAccelerator: false, click: () => send('copy') },
        { label: T('붙여넣기'), accelerator: 'CmdOrCtrl+V', registerAccelerator: false, click: () => send('paste') },
        { label: T('복제'), accelerator: 'CmdOrCtrl+D', registerAccelerator: false, click: () => send('duplicate') },
        { label: T('삭제'), accelerator: 'Delete', registerAccelerator: false, click: () => send('delete') },
        { type: 'separator' },
        { label: T('모두 선택'), accelerator: 'CmdOrCtrl+A', registerAccelerator: false, click: () => send('selectAll') },
        { type: 'separator' },
        { label: T('장비 빠른 추가...'), accelerator: 'CmdOrCtrl+K', registerAccelerator: false, click: () => send('quickAdd') },
        { label: T('패치 케이블 번호 정리 (C-001-A/B)'), click: () => send('renumberPatch') },
      ],
    },
    {
      label: T('보기(&V)'),
      submenu: [
        { label: T('배선도'), accelerator: 'CmdOrCtrl+1', click: () => send('viewDiagram') },
        { label: T('랙 구성도'), accelerator: 'CmdOrCtrl+2', click: () => send('viewRack') },
        { type: 'separator' },
        { label: T('자동 정렬'), accelerator: 'CmdOrCtrl+Shift+L', click: () => send('autoLayout') },
        { type: 'separator' },
        { label: T('새 페이지'), click: () => send('addPage') },
        { label: T('구역 상자 추가'), click: () => send('addZone') },
        { label: T('다음 페이지'), accelerator: 'CmdOrCtrl+PageDown', click: () => send('nextPage') },
        { label: T('이전 페이지'), accelerator: 'CmdOrCtrl+PageUp', click: () => send('prevPage') },
        { type: 'separator' },
        { label: T('하단 목록 접기/펴기'), accelerator: 'CmdOrCtrl+L', click: () => send('toggleCables') },
        { label: T('왼쪽 장비 목록 접기/펴기'), accelerator: 'CmdOrCtrl+Shift+[', click: () => send('toggleLeft') },
        { label: T('오른쪽 속성 접기/펴기'), accelerator: 'CmdOrCtrl+Shift+]', click: () => send('toggleRight') },
        { label: T('모두 접기/펴기 (도면 넓게)'), accelerator: 'CmdOrCtrl+Shift+\\', click: () => send('toggleAllPanels') },
        { type: 'separator' },
        { label: T('화면 확대'), role: 'zoomIn' },
        { label: T('화면 축소'), role: 'zoomOut' },
        { label: T('원래 크기'), role: 'resetZoom' },
        { label: T('전체 화면'), role: 'togglefullscreen' },
        ...(app.isPackaged ? [] : [{ type: 'separator' }, { label: T('개발자 도구'), role: 'toggleDevTools' }, { label: T('새로 고침'), role: 'reload' }]),
      ],
    },
    {
      label: T('도움말(&H)'),
      submenu: [
        { label: T('사용 설명서'), accelerator: 'F1', click: () => openManual() },
        { type: 'separator' },
        {
          label: T('정보'),
          click: async () => {
            const logo = nativeImage.createFromPath(path.join(__dirname, 'logo.png'));
            const { response } = await dialog.showMessageBox(win, {
              type: 'info',
              ...(logo.isEmpty() ? {} : { icon: logo }),
              title: appName(),
              message: `${appName()} v${app.getVersion()}`,
              detail: T('장비 간 신호 연결 배선도 편집기\n\n제작: TheFineSoft\n기획: Littlemadoros\n문의: {0}\n\nCopyright © 2026 TheFineSoft\n소스 코드 라이선스: Mozilla Public License 2.0\nTheFineSoft 이름과 로고는 상표이며 이 라이선스에 포함되지 않습니다.', { 0: CONTACT }),
              buttons: [T('확인'), T('문의 메일 쓰기'), T('메일 주소 복사')],
              defaultId: 0,
              cancelId: 0,
            });
            if (response === 1) shell.openExternal(`mailto:${CONTACT}?subject=${encodeURIComponent(T('[{0} v{1}] 문의', { 0: appName(), 1: app.getVersion() }))}`).catch(() => {});
            if (response === 2) clipboard.writeText(CONTACT);
          },
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  app.setAboutPanelOptions({
    applicationName: appName(),
    applicationVersion: app.getVersion(),
    copyright: 'Copyright © 2026 TheFineSoft',
    credits: T('기획: Littlemadoros\n문의: {0}', { 0: CONTACT }),
    iconPath: path.join(__dirname, 'logo.png'),
  });
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1000,
    minHeight: 640,
    title: appName(),
    icon: path.join(__dirname, 'logo.png'),
    backgroundColor: '#eef1f5',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // 맞춤법 검사 끔: 켜 두면 처음 실행 때 사전을 인터넷(Google)에서 받으려 함 (폐쇄망용 프로그램)
      spellcheck: false,
    },
  });

  buildMenu();
  win.once('ready-to-show', () => {
    win.maximize();
    win.show();
  });

  // 외부 페이지 이동/새 창 차단 (폐쇄망 단독 실행)
  // 문의 메일(mailto:)만 PC의 메일 프로그램으로 넘김
  const openMail = (url) => {
    if (url.startsWith('mailto:')) shell.openExternal(url).catch(() => {});
  };
  win.webContents.setWindowOpenHandler(({ url }) => {
    openMail(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!DEV_URL || !url.startsWith(DEV_URL)) {
      e.preventDefault();
      openMail(url);
    }
  });

  // 저장하지 않고 닫을 때 확인
  win.on('close', async (e) => {
    if (!dirty || forceClose) return;
    e.preventDefault();
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning',
      buttons: [T('저장'), T('저장 안 함'), T('취소')],
      defaultId: 0,
      cancelId: 2,
      title: appName(),
      message: T('변경 내용을 저장할까요?'),
    });
    if (response === 0) send('save-and-close');
    else if (response === 1) {
      // "저장 안 함": 버린 변경이 다음 실행 때 복구되지 않도록
      await recoveryChain;
      await fs.unlink(recoveryPath()).catch(() => {});
      forceClose = true;
      win.close();
    }
  });
  win.on('closed', () => {
    win = null;
    // 설명서 창만 남아 프로그램이 끝나지 않는 일이 없게
    if (manualWin && !manualWin.isDestroyed()) manualWin.close();
  });

  if (DEV_URL) win.loadURL(DEV_URL);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

// ── 사용 설명서 창 (v1.32) ──
// dist/manual/{ko,en}/*.html (빌드할 때 docs/manual 에서 만듦). 스크립트 없는 정적 페이지
// 설명서 안 링크는 이 창에서, 바깥 링크(GitHub·메일)는 PC의 기본 프로그램으로
let manualWin = null;
const manualBase = () => (DEV_URL ? new URL('manual/', DEV_URL).href : pathToFileURL(path.join(__dirname, '..', 'dist', 'manual') + path.sep).href);
function manualUrl(page) {
  const p = typeof page === 'string' && /^[\w.-]+\.html(#[^\s"'<>]*)?$/.test(page) ? page : 'index.html';
  return `${manualBase()}${lang() === 'en' ? 'en' : 'ko'}/${p}`;
}
function openManual(page) {
  const url = manualUrl(page);
  if (manualWin && !manualWin.isDestroyed()) {
    manualWin.loadURL(url);
    if (manualWin.isMinimized()) manualWin.restore();
    manualWin.show();
    manualWin.focus();
    return;
  }
  manualWin = new BrowserWindow({
    width: 1180,
    height: 860,
    minWidth: 520,
    minHeight: 400,
    title: T('사용 설명서'),
    icon: path.join(__dirname, 'logo.png'),
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, javascript: false, spellcheck: false },
  });
  manualWin.setMenu(null);
  const external = (u) => {
    if (/^(https?|mailto):/i.test(u)) shell.openExternal(u).catch(() => {});
  };
  manualWin.webContents.on('will-navigate', (e, u) => {
    if (u.startsWith(manualBase())) return;
    e.preventDefault();
    external(u);
  });
  manualWin.webContents.setWindowOpenHandler(({ url: u }) => {
    external(u);
    return { action: 'deny' };
  });
  manualWin.on('closed', () => (manualWin = null));
  manualWin.loadURL(url);
}
ipcMain.handle('open-manual', (_e, page) => openManual(page));

// ── IPC ──────────────────────────────────────
ipcMain.handle('get-initial-file', async () => {
  const f = pendingFile;
  pendingFile = null;
  if (!f) return null;
  try {
    return await readDiagram(f);
  } catch (err) {
    dialog.showErrorBox(appName(), T('파일을 열 수 없습니다.\n{0}\n{1}', { 0: f, 1: fileError(err, f).message }));
    return null;
  }
});

ipcMain.handle('open-diagram', async () => {
  const r = await dialog.showOpenDialog(win, { title: T('배선도 열기'), filters: diagramFilters(), properties: ['openFile'] });
  if (r.canceled || !r.filePaths[0]) return null;
  return readDiagram(r.filePaths[0]).catch((err) => {
    throw fileError(err, r.filePaths[0]);
  });
});

ipcMain.handle('open-text', async (_e, title, filters) => {
  const r = await dialog.showOpenDialog(win, { title, filters, properties: ['openFile'] });
  if (r.canceled || !r.filePaths[0]) return null;
  return readDiagram(r.filePaths[0]);
});

ipcMain.handle('open-binary', async (_e, title, filters) => {
  const r = await dialog.showOpenDialog(win, { title, filters, properties: ['openFile'] });
  if (r.canceled || !r.filePaths[0]) return null;
  const buf = await fs.readFile(r.filePaths[0]);
  return { path: r.filePaths[0], name: path.basename(r.filePaths[0]), base64: buf.toString('base64') };
});

ipcMain.handle('save-diagram', async (_e, filePath, content, suggestedName) => {
  // 대화상자로 고르지 않은 경로는 다시 물어봄
  let target = filePath && approved.has(path.resolve(filePath)) ? filePath : null;
  if (!target) {
    const r = await dialog.showSaveDialog(win, {
      title: T('배선도 저장'),
      defaultPath: suggestedName,
      filters: [{ name: T('배선도 파일'), extensions: ['wdg'] }],
    });
    if (r.canceled || !r.filePath) return null;
    target = r.filePath;
  }
  await writeAtomic(target, content, 'utf8');
  approve(target);
  return target;
});

ipcMain.handle('save-export', async (_e, suggestedName, data, encoding, filters) => {
  const r = await dialog.showSaveDialog(win, { title: T('내보내기'), defaultPath: suggestedName, filters });
  if (r.canceled || !r.filePath) return null;
  await writeAtomic(r.filePath, Buffer.from(data, encoding));
  return r.filePath;
});

ipcMain.handle('confirm-discard', async () => {
  const { response } = await dialog.showMessageBox(win, {
    type: 'warning',
    buttons: [T('저장'), T('저장 안 함'), T('취소')],
    defaultId: 0,
    cancelId: 2,
    title: appName(),
    message: T('변경 내용을 저장할까요?'),
  });
  return ['save', 'discard', 'cancel'][response];
});

ipcMain.on('set-dirty', (_e, value) => {
  dirty = !!value;
  win?.setDocumentEdited?.(dirty);
});

ipcMain.on('close-window', () => {
  forceClose = true;
  win?.close();
});

// ── 커넥터 라이브러리: 사용자 데이터 폴더/connectors.json ──
const connectorsPath = () => path.join(app.getPath('userData'), 'connectors.json');
ipcMain.handle('connectors-read', async () => {
  try {
    return await fs.readFile(connectorsPath(), 'utf8');
  } catch {
    return null;
  }
});
/** 덮어쓰기 전에, 읽을 수 없는(손상된) 라이브러리 파일은 따로 남김 (조용히 빈 목록으로 덮어써 잃지 않게) */
async function keepBroken(file, kind) {
  let text;
  try {
    text = await fs.readFile(file, 'utf8');
  } catch {
    return;
  }
  try {
    if (JSON.parse(text)?.kind === kind) return;
  } catch {
    /* 손상 */
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  await fs.copyFile(file, file.replace(/\.json$/, `.broken-${stamp}.json`)).catch(() => {});
}
ipcMain.handle('connectors-write', async (_e, content) => {
  await fs.mkdir(path.dirname(connectorsPath()), { recursive: true });
  await keepBroken(connectorsPath(), 'wiring-diagram-connectors');
  await writeAtomic(connectorsPath(), String(content), 'utf8');
});

// ── 규격 라이브러리: 사용자 데이터 폴더/specs.json ──
const specsPath = () => path.join(app.getPath('userData'), 'specs.json');
ipcMain.handle('specs-read', async () => {
  try {
    return await fs.readFile(specsPath(), 'utf8');
  } catch {
    return null;
  }
});
ipcMain.handle('specs-write', async (_e, content) => {
  await fs.mkdir(path.dirname(specsPath()), { recursive: true });
  await keepBroken(specsPath(), 'wiring-diagram-specs');
  await writeAtomic(specsPath(), String(content), 'utf8');
});

// ── 환경설정: 사용자 데이터 폴더/settings.json ──
const settingsPath = () => path.join(app.getPath('userData'), 'settings.json');
ipcMain.handle('settings-read', async () => {
  try {
    return await fs.readFile(settingsPath(), 'utf8');
  } catch {
    return null;
  }
});
ipcMain.handle('settings-write', async (_e, content) => {
  await fs.mkdir(path.dirname(settingsPath()), { recursive: true });
  await keepBroken(settingsPath(), 'wiring-diagram-settings');
  await writeAtomic(settingsPath(), String(content), 'utf8');
});
// 화면 다시 불러오기 (언어 바꿀 때). 화면 쪽 location.reload 는 will-navigate 에서 막히므로 여기서
ipcMain.handle('reload-window', () => { if (win) win.webContents.reload(); });
// 화면 언어 → 메뉴·대화상자도 같은 언어로
ipcMain.handle('set-language', (_e, l) => {
  const v = String(l || 'ko');
  if (v !== 'ko' && !CATALOGS[v]) return;
  if (v === LANG) return;
  LANG = v;
  buildMenu();
  if (win) win.setTitle(appName());
});
// 화면 테마 (메뉴·대화상자도 같이)
ipcMain.handle('set-theme', (_e, theme) => {
  nativeTheme.themeSource = ['light', 'dark'].includes(theme) ? theme : 'system';
});
// 데이터 폴더 위치 (환경설정 → 정보)
ipcMain.handle('app-info', () => ({ userData: app.getPath('userData'), version: app.getVersion(), platform: process.platform, edition: 'standard' }));
ipcMain.handle('open-data-folder', () => shell.openPath(app.getPath('userData')));

// ── 도면 보관함 (SQLite) ──
const { Library, SCHEMA_VERSION } = require('./library.cjs');
const backup = require('./backup.cjs');
let library = null;
const libFile = () => path.join(app.getPath('userData'), 'library.db');
const lib = () => {
  if (!library) library = new Library(libFile());
  return library;
};

// ── 보관함 자동 백업 (v1.31) ──
// 바뀐 게 있을 때만: 시작 8초 뒤(비정상 종료로 남은 변경), 실행 중 N시간마다, 끌 때
let backupNotified = '';
function runAutoBackup(reason, override) {
  const ud = app.getPath('userData');
  const cfg = backup.cleanConfig({ ...backup.readConfig(ud), ...(override || {}) });
  const force = reason === 'manual';
  if (!cfg.enabled && !force) return { skipped: 'off' };
  if (!library && !fs0.existsSync(libFile())) return { skipped: 'no-vault' };
  const state = backup.readState(ud);
  let fp;
  try {
    fp = lib().fingerprint();
  } catch (err) {
    return { error: err.message };
  }
  if (!force && state.fingerprint === fp) return { skipped: 'same' };
  if (reason === 'timer' && (!cfg.everyHours || (state.lastAt && Date.now() - Date.parse(state.lastAt) < cfg.everyHours * 3600e3))) return { skipped: 'wait' };
  const dir = backup.folderOf(cfg, ud);
  try {
    fs0.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, backup.autoName(dir));
    backup.makeBackup(lib(), file, ud, { app_version: app.getVersion(), edition: 'standard', reason });
    const removed = backup.prune(dir, cfg.keep);
    backup.writeState(ud, { lastAt: new Date().toISOString(), lastFile: file, fingerprint: fp, lastError: null });
    backupNotified = '';
    return { file, removed };
  } catch (err) {
    const msg = ['EEXIST', 'ENOTDIR'].includes(err && err.code) ? T('백업 폴더로 쓸 수 없습니다: 같은 이름의 파일이 있습니다 ({0}).', { 0: dir }) : fileError(err, dir).message;
    backup.writeState(ud, { ...state, lastError: msg, lastErrorAt: new Date().toISOString() });
    // 같은 실패는 한 번만 알림 (USB가 빠졌을 때 계속 뜨지 않게)
    if (reason !== 'quit' && backupNotified !== msg) {
      backupNotified = msg;
      win?.webContents.send('backup-failed', msg);
    }
    return { error: msg };
  }
}
app.whenReady().then(() => {
  setTimeout(() => runAutoBackup('start'), 8000);
  setInterval(() => runAutoBackup('timer'), 10 * 60 * 1000);
});
app.on('will-quit', () => {
  if (library) runAutoBackup('quit');
  library?.close();
});

function backupStatus(override) {
  const ud = app.getPath('userData');
  const cfg = backup.cleanConfig({ ...backup.readConfig(ud), ...(override || {}) });
  const dir = backup.folderOf(cfg, ud);
  const st = backup.readState(ud);
  return {
    folder: dir,
    defaultFolder: backup.defaultFolder(ud),
    lastAt: st.lastAt ?? null,
    lastFile: st.lastFile ?? null,
    lastError: st.lastError ?? null,
    lastErrorAt: st.lastErrorAt ?? null,
    files: backup.listAuto(dir).slice(0, 100).map(({ name, size, stamp }) => ({ name, size, stamp })),
  };
}
ipcMain.handle('backup-status', (_e, override) => backupStatus(override));
ipcMain.handle('backup-now', (_e, override) => {
  const r = runAutoBackup('manual', override);
  if (r.error) throw new Error(r.error);
  return { ...backupStatus(override), file: r.file };
});
ipcMain.handle('backup-pick-folder', async (_e, current) => {
  const r = await dialog.showOpenDialog(win, { title: T('자동 백업 폴더'), defaultPath: current || backup.defaultFolder(app.getPath('userData')), properties: ['openDirectory', 'createDirectory'] });
  return r.canceled || !r.filePaths[0] ? null : r.filePaths[0];
});
ipcMain.handle('backup-open-folder', async (_e, override) => {
  const ud = app.getPath('userData');
  const dir = backup.folderOf(backup.cleanConfig({ ...backup.readConfig(ud), ...(override || {}) }), ud);
  fs0.mkdirSync(dir, { recursive: true });
  return shell.openPath(dir);
});

/** 백업에서 되살리기: 고르기 → 살펴보기 → 확인 → 지금 보관함을 따로 남기고 → 바꿔 넣기 */
ipcMain.handle('backup-restore', async (_e, override) => {
  const ud = app.getPath('userData');
  const dir = backup.folderOf(backup.cleanConfig({ ...backup.readConfig(ud), ...(override || {}) }), ud);
  const pick = await dialog.showOpenDialog(win, {
    title: T('백업에서 되살리기'),
    defaultPath: fs0.existsSync(dir) ? dir : ud,
    filters: [{ name: T('보관함 백업'), extensions: ['db'] }],
    properties: ['openFile'],
  });
  if (pick.canceled || !pick.filePaths[0]) return null;
  const file = path.resolve(pick.filePaths[0]);
  if (file === path.resolve(libFile())) throw new Error(T('지금 쓰는 보관함 파일입니다. 백업 파일을 고르세요.'));
  let info;
  try {
    info = backup.inspectBackup(file, SCHEMA_VERSION);
  } catch (err) {
    const why = {
      missing: T('파일을 찾을 수 없습니다.'),
      'not-db': T('보관함 백업 파일이 아닙니다 (SQLite 파일 아님).'),
      'not-vault': T('도면 보관함 백업이 아닙니다.'),
      newer: T('더 새로운 버전의 프로그램에서 만든 백업입니다. 프로그램을 업데이트한 뒤 되살리세요.'),
      broken: T('백업 파일이 손상되었습니다. 다른 백업을 고르세요.'),
    }[err.code];
    throw new Error(why || T('백업을 읽을 수 없습니다: {0}', { 0: err.message }));
  }
  const cur = library || fs0.existsSync(libFile()) ? lib().stats() : { drawings: 0 };
  const when = new Date(info.createdAt).toLocaleString(lang() === 'ko' ? 'ko-KR' : 'en-US');
  const { response, checkboxChecked } = await dialog.showMessageBox(win, {
    type: 'warning',
    buttons: [T('되살리기'), T('취소')],
    defaultId: 1,
    cancelId: 1,
    title: T('백업에서 되살리기'),
    message: T('도면 보관함을 이 백업으로 바꿉니다.'),
    detail: T('백업: {0}\n만든 때: {1}\n도면 {2}개 · 버전 {3}개{4}\n\n지금 보관함(도면 {5}개)은 바꾸기 전에 같은 폴더에 "{6}…"로 따로 저장합니다.', {
      0: path.basename(file),
      1: when,
      2: info.drawings,
      3: info.versions,
      4: info.titles.length ? `\n${info.titles.join(', ')}${info.drawings > info.titles.length ? ' …' : ''}` : '',
      5: cur.drawings,
      6: backup.BEFORE_RESTORE_PREFIX,
    }),
    checkboxLabel: info.aux.length ? T('장비 라이브러리·커넥터·환경설정도 이 백업으로 되살리기') : undefined,
    checkboxChecked: false,
  });
  if (response !== 0) return null;
  // 1) 지금 보관함을 따로 남김 (되살린 뒤 마음이 바뀌어도 돌아갈 수 있게)
  fs0.mkdirSync(dir, { recursive: true });
  let saved = null;
  if (library || fs0.existsSync(libFile())) {
    saved = path.join(dir, `${backup.BEFORE_RESTORE_PREFIX}${backup.stamp()}.db`);
    backup.makeBackup(lib(), saved, ud, { app_version: app.getVersion(), reason: 'before-restore' });
  }
  // 2) 바꿔 넣기: 임시 파일로 복사 → 보관함 닫기 → 이름 바꾸기 (복사가 실패하면 아무것도 안 바뀜)
  const tmp = `${libFile()}.restore`;
  fs0.copyFileSync(file, tmp);
  library?.close();
  library = null;
  for (const ext of ['-wal', '-shm']) fs0.rmSync(libFile() + ext, { force: true });
  fs0.renameSync(tmp, libFile());
  lib().db.exec('DROP TABLE IF EXISTS backup_files; DROP TABLE IF EXISTS backup_info;');
  // 3) 데이터 파일 (고른 경우만)
  const aux = [];
  if (checkboxChecked) {
    for (const f of backup.readAux(file)) {
      await writeAtomic(path.join(ud, f.name), f.content, 'utf8');
      aux.push(f.name);
    }
  }
  // 다음 자동 백업이 바로 되살린 내용을 남기도록
  backup.writeState(ud, { ...backup.readState(ud), fingerprint: null });
  return { file, drawings: info.drawings, versions: info.versions, saved, aux };
});

/** 보관함 IPC: 오류는 한글 메시지로 렌더러에 전달 */
function libHandle(channel, fn) {
  ipcMain.handle(channel, async (_e, ...args) => {
    try {
      return await fn(...args);
    } catch (err) {
      throw new Error(err && err.code === 'SQLITE_BUSY' ? T('보관함을 다른 창에서 쓰는 중입니다. 잠시 후 다시 시도하세요.') : T('보관함 오류: {0}', { 0: err && err.message }));
    }
  });
}
libHandle('lib-list', () => lib().list());
libHandle('lib-versions', (id) => lib().versions(id));
libHandle('lib-get', (id, ver) => lib().get(id, ver));
libHandle('lib-save', (content, opts) => {
  const sourcePath = opts?.sourcePath && approved.has(path.resolve(opts.sourcePath)) ? path.resolve(opts.sourcePath) : null;
  return lib().save(content, { author: opts?.author ?? lib().getMeta('author') ?? os.userInfo().username, comment: opts?.comment ?? '', sourcePath });
});
libHandle('lib-comment', (id, ver, text) => lib().setComment(id, ver, String(text ?? '')));
libHandle('lib-remove', (id) => lib().remove(id));
libHandle('lib-trash', () => lib().trash());
libHandle('lib-restore', (id) => lib().restore(id));
libHandle('lib-purge', (id) => lib().purge(id));
libHandle('lib-stats', () => ({ ...lib().stats(), author: lib().getMeta('author') ?? os.userInfo().username }));
libHandle('lib-set-author', (name) => lib().setMeta('author', String(name ?? '').slice(0, 60)));
libHandle('lib-projects', () => lib().projects());
libHandle('lib-project', (id) => lib().project(String(id)));
libHandle('lib-save-project', (p) => lib().saveProject(p && typeof p === 'object' ? p : {}));
libHandle('lib-delete-project', (id) => lib().deleteProject(String(id)));
libHandle('lib-drawing-status', (id, status) => lib().setDrawingStatus(String(id), String(status ?? 'draft')));
libHandle('lib-project-cables', (projectId, exceptId) => lib().projectCables(String(projectId), exceptId ? String(exceptId) : ''));
libHandle('lib-assign-project', (ids, ref) => lib().assignProject(Array.isArray(ids) ? ids.map(String) : [], ref && typeof ref === 'object' ? ref : null, lib().getMeta('author') ?? os.userInfo().username));
libHandle('lib-find-path', (p) => (p ? lib().findByPath(path.resolve(p)) : null));
libHandle('lib-backup', async () => {
  const stamp = new Date().toISOString().slice(0, 10);
  const r = await dialog.showSaveDialog(win, {
    title: T('도면 보관함 백업'),
    defaultPath: T('배선도보관함-{0}.db', { 0: stamp }),
    filters: [{ name: T('보관함 백업'), extensions: ['db'] }],
  });
  if (r.canceled || !r.filePath) return null;
  lib().backup(r.filePath);
  return r.filePath;
});

// ── 사용자 장비 템플릿: 사용자 데이터 폴더/templates.json ──
const libraryPath = () => path.join(app.getPath('userData'), 'templates.json');

ipcMain.handle('library-read', async () => {
  try {
    return await fs.readFile(libraryPath(), 'utf8');
  } catch {
    return null;
  }
});

/** 템플릿 파일 백업 (v1.25 장비 라이브러리 변환 전): templates.<suffix>.json, 이미 있으면 그대로 */
ipcMain.handle('library-backup', async (_e, suffix) => {
  const safe = String(suffix || 'backup').replace(/[^\w.-]/g, '_');
  const to = libraryPath().replace(/\.json$/, `.${safe}.json`);
  try {
    await fs.access(to);
    return to;
  } catch {
    /* 없음 → 새로 */
  }
  try {
    await fs.copyFile(libraryPath(), to);
    return to;
  } catch {
    return null;
  }
});

ipcMain.handle('library-write', async (_e, content) => {
  await fs.mkdir(path.dirname(libraryPath()), { recursive: true });
  await keepBroken(libraryPath(), 'wiring-diagram-templates');
  await writeAtomic(libraryPath(), content, 'utf8');
});

// ── 자동 복구본: 사용자 데이터 폴더/recovery.json ──
const recoveryPath = () => path.join(app.getPath('userData'), 'recovery.json');
let recoveryChain = Promise.resolve();

ipcMain.on('recovery-read', (e) => {
  try {
    const text = require('node:fs').readFileSync(recoveryPath(), 'utf8');
    // 지난번 작업 파일은 다시 저장할 수 있게 허용
    try {
      approve(JSON.parse(text).filePath);
    } catch {
      /* 무시 */
    }
    e.returnValue = text;
  } catch {
    e.returnValue = null;
  }
});

ipcMain.handle('recovery-write', (_e, content) => {
  // 차례대로 기록 (겹쳐 쓰기 방지)
  recoveryChain = recoveryChain
    .then(async () => {
      await fs.mkdir(path.dirname(recoveryPath()), { recursive: true });
      await writeAtomic(recoveryPath(), content, 'utf8');
    })
    .catch(() => {});
  return recoveryChain;
});

// ── PDF: 숨은 창에 인쇄용 HTML을 띄워 printToPDF ──
ipcMain.handle('export-pdf', async (_e, html, suggestedName, paper, footer) => {
  const r = await dialog.showSaveDialog(win, {
    title: T('PDF로 내보내기'),
    defaultPath: suggestedName,
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (r.canceled || !r.filePath) return null;

  const tmpHtml = path.join(os.tmpdir(), `wiring-print-${Date.now()}.html`);
  await fs.writeFile(tmpHtml, html, 'utf8');
  const pw = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
  try {
    await pw.loadFile(tmpHtml);
    const pdf = await pw.webContents.printToPDF({
      pageSize: paper === 'A4' ? 'A4' : 'A3',
      landscape: true,
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: footer,
    });
    await fs.writeFile(r.filePath, pdf);
    return r.filePath;
  } finally {
    pw.destroy();
    fs.unlink(tmpHtml).catch(() => {});
  }
});

// 입력칸에 포커스가 있을 때 메뉴로 실행한 편집 명령 → 기본 글자 편집
ipcMain.on('native-edit', (_e, cmd) => {
  const wc = win?.webContents;
  if (wc && ['undo', 'redo', 'cut', 'copy', 'paste', 'selectAll'].includes(cmd)) wc[cmd]();
});
