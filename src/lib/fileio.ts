/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 파일 입출력 계층.
 * - 데스크톱(Electron): preload가 노출한 window.wiringApi로 네이티브 대화상자 + 실제 파일 저장
 * - 브라우저: 다운로드 / <input type=file> / 인쇄 대화상자로 대체
 * App은 이 모듈만 사용하므로 나중에 실행 환경을 바꿔도 이 파일만 고치면 됩니다.
 */
import type { Paper, ProjectRef } from '../types';
import type { DrawingStatus, Project, ProjectCableUse } from './project';
import { download } from './graph';
import { tr } from '../i18n';

export interface OpenedFile {
  path: string | null;
  name: string;
  content: string;
}

export type DiscardChoice = 'save' | 'discard' | 'cancel';
export type EditCommand = 'undo' | 'redo' | 'cut' | 'copy' | 'paste' | 'selectAll';
export type MenuCommand =
  | 'new' | 'open' | 'save' | 'saveAs' | 'sample'
  | 'exportPng' | 'exportCsv' | 'exportPdf' | 'toggleCables' | 'toggleLeft' | 'toggleRight' | 'toggleAllPanels' | 'save-and-close'
  | 'importTemplates' | 'exportTemplates'
  | 'autoLayout' | 'quickAdd' | 'viewDiagram' | 'viewRack'
  | 'library' | 'saveVersion' | 'versions' | 'revisions' | 'libraryBundle' | 'libraryBackup' | 'restoreBackup' | 'connectors' | 'wireNumbers' | 'specs' | 'registerDevice' | 'settings'
  | 'importCsv' | 'exportSvg' | 'exportDxf' | 'renumberPatch' | 'nextPage' | 'prevPage' | 'addPage' | 'addZone'
  | EditCommand | 'duplicate' | 'delete';

export interface Filter { name: string; extensions: string[] }

/** 보관함 목록 한 줄 */
export interface LibDrawing {
  id: string;
  title: string;
  drawingNo: string;
  site: string;
  revision: string;
  createdAt: string;
  updatedAt: string;
  latestVer: number;
  nodeCount: number;
  edgeCount: number;
  sourcePath: string | null;
  versionCount: number;
  bytes: number;
  /** v1.27 프로젝트 */
  projectId: string | null;
  discipline: string;
  seq: number | null;
  status: DrawingStatus;
  cableCount: number;
}
export interface LibVersion {
  ver: number;
  createdAt: string;
  author: string;
  comment: string;
  revision: string;
  nodeCount: number;
  edgeCount: number;
  bytes: number;
}
export interface LibStats { drawings: number; versions: number; images: number; bytes: number; file: string; author: string }

export interface LibraryApi {
  list(): Promise<LibDrawing[]>;
  versions(id: string): Promise<LibVersion[]>;
  get(id: string, ver?: number): Promise<{ ver: number; content: string }>;
  save(content: string, opts: { comment?: string; author?: string; sourcePath?: string | null }): Promise<{ id: string; ver: number; created: boolean }>;
  setComment(id: string, ver: number, text: string): Promise<void>;
  remove(id: string): Promise<void>;
  trash(): Promise<{ id: string; title: string; drawingNo: string; deletedAt: string; latestVer: number }[]>;
  restore(id: string): Promise<void>;
  purge(id: string): Promise<void>;
  stats(): Promise<LibStats>;
  setAuthor(name: string): Promise<void>;
  findByPath(p: string): Promise<string | null>;
  backup(): Promise<string | null>;
  // ── 프로젝트 (v1.27) ──
  projects(): Promise<Project[]>;
  project(id: string): Promise<Project | null>;
  saveProject(p: Partial<Project>): Promise<Project>;
  deleteProject(id: string): Promise<void>;
  setDrawingStatus(id: string, status: DrawingStatus): Promise<void>;
  projectCables(projectId: string, exceptId?: string): Promise<ProjectCableUse[]>;
  assignProject(ids: string[], ref: ProjectRef | null): Promise<number>;
}

/** electron/preload.cjs 가 노출하는 API */
export interface DesktopApi {
  getInitialFile(): Promise<OpenedFile | null>;
  openDiagram(): Promise<OpenedFile | null>;
  openText(title: string, filters: Filter[]): Promise<OpenedFile | null>;
  openBinary(title: string, filters: Filter[]): Promise<{ path: string; name: string; base64: string } | null>;
  saveDiagram(path: string | null, content: string, suggestedName: string): Promise<string | null>;
  saveExport(suggestedName: string, data: string, encoding: 'utf8' | 'base64', filters: Filter[]): Promise<string | null>;
  exportPdf(html: string, suggestedName: string, paper: Paper, footer: string): Promise<string | null>;
  readLibrary(): Promise<string | null>;
  writeLibrary(content: string): Promise<void>;
  /** 템플릿 파일 백업 사본 만들기 → 사본 경로 (없으면 null) */
  backupLibrary?(suffix: string): Promise<string | null>;
  nativeEdit(cmd: EditCommand): void;
  confirmDiscard(): Promise<DiscardChoice>;
  setDirty(dirty: boolean): void;
  closeWindow(): void;
  onMenu(cb: (cmd: MenuCommand) => void): () => void;
  onOpenFile(cb: (file: OpenedFile) => void): () => void;
  /** 자동 복구본 (시작할 때 한 번, 동기) */
  readRecoverySync(): string | null;
  readConnectors(): Promise<string | null>;
  writeConnectors(content: string): Promise<void>;
  readSettings(): Promise<string | null>;
  writeSettings(content: string): Promise<void>;
  setTheme(theme: string): Promise<void>;
  /** 메뉴·대화상자 언어 (v1.28) */
  setLanguage?(lang: string): Promise<void>;
  reloadWindow?(): Promise<void>;
  appInfo(): Promise<{ userData: string; version: string; platform: string }>;
  openDataFolder(): Promise<string>;
  readSpecs(): Promise<string | null>;
  writeSpecs(content: string): Promise<void>;
  /** 도면 보관함 (SQLite) */
  library: LibraryApi;
  writeRecovery(content: string): Promise<void>;
  /** 보관함 자동 백업 (v1.31) */
  backup?: BackupApi;
  /** 사용 설명서 창 열기 (v1.32). page 예: '07-vault.html#백업' */
  openManual?(page?: string): Promise<void>;
}

export interface AutoBackupConfig {
  enabled: boolean;
  /** 비어 있으면 기본 폴더 (사용자 데이터 폴더/backups) */
  folder: string;
  /** 남길 자동 백업 수 */
  keep: number;
  /** 실행 중 백업 간격(시간). 0 = 시작·끌 때만 */
  everyHours: number;
}
export interface BackupStatus {
  folder: string;
  defaultFolder: string;
  lastAt: string | null;
  lastFile: string | null;
  lastError: string | null;
  lastErrorAt: string | null;
  files: { name: string; size: number; stamp: string }[];
}
export interface RestoreResult { file: string; drawings: number; versions: number; saved: string | null; aux: string[] }
export interface BackupApi {
  status(override?: Partial<AutoBackupConfig>): Promise<BackupStatus>;
  now(override?: Partial<AutoBackupConfig>): Promise<BackupStatus & { file: string }>;
  pickFolder(current?: string): Promise<string | null>;
  openFolder(override?: Partial<AutoBackupConfig>): Promise<string>;
  restore(override?: Partial<AutoBackupConfig>): Promise<RestoreResult | null>;
  onFailed(cb: (msg: string) => void): () => void;
}

declare global {
  interface Window { wiringApi?: DesktopApi }
}

export const desktop: DesktopApi | undefined = typeof window !== 'undefined' ? window.wiringApi : undefined;
export const isDesktop = !!desktop;

export const FILE_EXT = 'wdg';

export const baseName = (p: string) => p.split(/[\\/]/).pop() ?? p;

/** 브라우저용: 파일 선택 창 */
function pickFileInBrowser(accept: string): Promise<OpenedFile | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = async () => {
      const f = input.files?.[0];
      resolve(f ? { path: null, name: f.name, content: await f.text() } : null);
    };
    input.click();
  });
}

export async function openDiagramFile(): Promise<OpenedFile | null> {
  return desktop ? desktop.openDiagram() : pickFileInBrowser(`.${FILE_EXT},.json,application/json`);
}

export async function openJsonFile(title: string): Promise<OpenedFile | null> {
  return desktop
    ? desktop.openText(title, [{ name: 'JSON', extensions: ['json'] }])
    : pickFileInBrowser('.json,application/json');
}

/** 저장 성공 시 저장된 경로(브라우저는 파일명) 반환, 취소 시 null */
/**
 * 저장 대화상자에 넣을 파일 이름: Windows에서 쓸 수 없는 글자(\ / : * ? " < > |)와
 * 제어 문자는 '_'로, 끝의 점·공백 제거, 너무 긴 이름은 자름
 */
export function safeFileName(name: string, fallback = tr('배선도')) {
  const cleaned = name
    // eslint-disable-next-line no-control-regex -- 파일 이름에서 제어 문자 제거
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '')
    .slice(0, 120);
  return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(cleaned) || !cleaned ? fallback : cleaned;
}

export async function saveDiagramFile(path: string | null, content: string, title: string): Promise<string | null> {
  const suggested = `${safeFileName(title)}.${FILE_EXT}`;
  if (desktop) return desktop.saveDiagram(path, content, suggested);
  download(suggested, content, 'application/json');
  return suggested;
}

export async function savePng(title: string, dataUrl: string) {
  const name = `${safeFileName(title)}.png`;
  if (desktop) return desktop.saveExport(name, dataUrl.split(',')[1], 'base64', [{ name: tr('PNG 이미지'), extensions: ['png'] }]);
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = name;
  a.click();
  return name;
}

export async function saveCsv(title: string, csv: string, suffix = tr('케이블목록')) {
  const name = `${safeFileName(`${title || tr('배선도')}-${suffix}`)}.csv`;
  if (desktop) return desktop.saveExport(name, csv, 'utf8', [{ name: tr('CSV (엑셀)'), extensions: ['csv'] }]);
  download(name, csv, 'text/csv;charset=utf-8');
  return name;
}

/** 바이트로 열기 (CSV 인코딩 판별용) */
export async function openBytes(title: string, accept: string, filters: Filter[]): Promise<{ name: string; bytes: Uint8Array } | null> {
  if (desktop) {
    const f = await desktop.openBinary(title, filters);
    if (!f) return null;
    const bin = atob(f.base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { name: f.name, bytes };
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = async () => {
      const f = input.files?.[0];
      resolve(f ? { name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) } : null);
    };
    input.click();
  });
}

export async function saveSvg(title: string, svg: string) {
  const name = `${safeFileName(title)}.svg`;
  if (desktop) return desktop.saveExport(name, svg, 'utf8', [{ name: tr('SVG 벡터 그림'), extensions: ['svg'] }]);
  download(name, svg, 'image/svg+xml');
  return name;
}

export async function saveDxf(title: string, dxf: string) {
  const name = `${safeFileName(title)}.dxf`;
  if (desktop) return desktop.saveExport(name, dxf, 'utf8', [{ name: tr('DXF (AutoCAD 도면)'), extensions: ['dxf'] }]);
  download(name, dxf, 'application/dxf');
  return name;
}

/** 글 파일 열기 (확장자 지정) */
export async function openTextFile(title: string, filters: Filter[], accept: string): Promise<OpenedFile | null> {
  return desktop ? desktop.openText(title, filters) : pickFileInBrowser(accept);
}

/** 글 파일 저장 (확장자 지정) */
export async function saveTextFile(suggestedName: string, text: string, filters: Filter[]) {
  if (desktop) return desktop.saveExport(suggestedName, text, 'utf8', filters);
  download(suggestedName, text, 'application/json');
  return suggestedName;
}

export async function saveJson(suggestedName: string, json: string) {
  if (desktop) return desktop.saveExport(suggestedName, json, 'utf8', [{ name: 'JSON', extensions: ['json'] }]);
  download(suggestedName, json, 'application/json');
  return suggestedName;
}

export async function confirmDiscard(): Promise<DiscardChoice> {
  if (desktop) return desktop.confirmDiscard();
  return window.confirm(tr('저장하지 않은 변경 내용이 있습니다. 버리고 계속할까요?')) ? 'discard' : 'cancel';
}
