/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 환경설정 (PC마다: 사용자 데이터 폴더/settings.json, 브라우저는 localStorage)
 * - 장비 목록(팔레트): 숨길 장비·묶음, 묶음 순서
 * - 새 도면·새 장비 기본값, 화면(격자 맞춤·미니맵·테마)
 */
import { desktop, type AutoBackupConfig } from './fileio';
import { CATEGORY_ORDER, USER_CATEGORY, type DeviceTemplate } from '../templates';
import type { DeviceView, Paper, TableType } from '../types';
import { cleanTableTypes } from './scenes';
import { LANGS, tr, type Lang } from '../i18n';

export type Theme = 'system' | 'light' | 'dark';

export interface AppSettings {
  version: 1;
  /** 팔레트·빠른 추가에서 뺀 장비 (템플릿 key) */
  hiddenTemplates: string[];
  /** 통째로 뺀 묶음 */
  hiddenCategories: string[];
  /** 묶음 순서 (비어 있으면 기본 순서). 목록에 없는 묶음은 뒤에 기본 순서로 */
  categoryOrder: string[];
  /** 새로 놓는 장비의 표시 크기 */
  newDeviceView: DeviceView;
  /** 새 도면 기본값 */
  defaultAuthor: string;
  defaultSite: string;
  defaultPaper: Paper;
  /** 화면 */
  snapToGrid: boolean;
  showMinimap: boolean;
  theme: Theme;
  /** 3D 설치도 저사양 모드 (계단 현상 보정·고해상도 끔) */
  low3d: boolean;
  /** 화면 언어 (v1.28) */
  language: Lang;
  /** 3D 설치도: 등록한 테이블 종류 (Pro) */
  tableTypes: TableType[];
  /** 3D 설치도: 고를 수 없게 뺀 테이블 종류 id (기본·등록 모두) */
  hiddenTables: string[];
  /** 보관함 자동 백업 (v1.31, 데스크톱). 메인 프로세스가 settings.json 에서 직접 읽음 */
  autoBackup: AutoBackupConfig;
}

/** 실행 중 자동 백업 간격(시간). 0 = 시작·끌 때만 */
export const BACKUP_HOURS = [0, 1, 4, 8, 24] as const;
export const DEFAULT_AUTO_BACKUP: AutoBackupConfig = { enabled: true, folder: '', keep: 14, everyHours: 4 };
/** electron/backup.cjs 의 cleanConfig 와 같은 규칙 */
export function cleanAutoBackup(v: unknown): AutoBackupConfig {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const keep = Math.round(Number(o.keep));
  return {
    enabled: o.enabled !== false,
    folder: typeof o.folder === 'string' ? o.folder.trim() : '',
    keep: Number.isFinite(keep) ? Math.min(100, Math.max(1, keep)) : DEFAULT_AUTO_BACKUP.keep,
    everyHours: (BACKUP_HOURS as readonly number[]).includes(Number(o.everyHours)) ? Number(o.everyHours) : DEFAULT_AUTO_BACKUP.everyHours,
  };
}

export const DEFAULT_SETTINGS: AppSettings = {
  version: 1,
  hiddenTemplates: [],
  hiddenCategories: [],
  categoryOrder: [],
  newDeviceView: 'full',
  defaultAuthor: '',
  defaultSite: '',
  defaultPaper: 'A3',
  snapToGrid: true,
  showMinimap: true,
  theme: 'system',
  language: 'ko',
  low3d: false,
  tableTypes: [],
  hiddenTables: [],
  autoBackup: { ...DEFAULT_AUTO_BACKUP },
};

const KIND = 'wiring-diagram-settings';
const LS_KEY = 'wiring-diagram:settings:v1';
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const pick = <T extends string>(v: unknown, ok: readonly T[], d: T): T => (ok.includes(v as T) ? (v as T) : d);

export function parseSettings(text: string): AppSettings {
  const raw = JSON.parse(text);
  if (raw?.kind !== KIND) throw new Error(tr('환경설정 파일이 아닙니다.'));
  const s = raw.settings ?? {};
  return {
    version: 1,
    hiddenTemplates: strs(s.hiddenTemplates),
    hiddenCategories: strs(s.hiddenCategories),
    categoryOrder: strs(s.categoryOrder),
    newDeviceView: pick(s.newDeviceView, ['full', 'compact', 'icon'] as const, 'full'),
    defaultAuthor: typeof s.defaultAuthor === 'string' ? s.defaultAuthor : '',
    defaultSite: typeof s.defaultSite === 'string' ? s.defaultSite : '',
    defaultPaper: pick(s.defaultPaper, ['A3', 'A4'] as const, 'A3'),
    snapToGrid: s.snapToGrid !== false,
    showMinimap: s.showMinimap !== false,
    theme: pick(s.theme, ['system', 'light', 'dark'] as const, 'system'),
    low3d: s.low3d === true,
    language: pick(s.language, LANGS.map((l) => l.code), 'ko'),
    // 일반판에서도 그대로 읽고 저장 (Pro로 바꿔도 이어지게)
    tableTypes: cleanTableTypes(s.tableTypes),
    hiddenTables: strs(s.hiddenTables),
    autoBackup: cleanAutoBackup(s.autoBackup),
  };
}

export const settingsToFile = (s: AppSettings) => JSON.stringify({ kind: KIND, version: 1, settings: s }, null, 1);

export async function loadSettings(): Promise<{ settings: AppSettings; error?: string }> {
  try {
    const raw = desktop ? await desktop.readSettings() : localStorage.getItem(LS_KEY);
    return { settings: raw ? parseSettings(raw) : { ...DEFAULT_SETTINGS } };
  } catch (e) {
    return { settings: { ...DEFAULT_SETTINGS }, error: e instanceof Error ? e.message : String(e) };
  }
}

// 저장은 순서대로, 빠르게 이어지는 변경은 모아서
let chain: Promise<void> = Promise.resolve();
let timer: ReturnType<typeof setTimeout> | null = null;
let latest: AppSettings | null = null;
export function saveSettings(s: AppSettings, delay = 300) {
  latest = s;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    const text = settingsToFile(latest!);
    chain = chain
      .then(async () => {
        if (desktop) await desktop.writeSettings(text);
        else localStorage.setItem(LS_KEY, text);
      })
      .catch((e) => console.warn('환경설정 저장 실패', e));
  }, delay);
}

/** 바로 저장하고 끝날 때까지 기다림 (언어 바꾼 뒤 다시 불러오기 전에) */
export async function saveSettingsNow(s: AppSettings) {
  if (timer) clearTimeout(timer);
  timer = null;
  latest = s;
  const text = settingsToFile(s);
  chain = chain
    .then(async () => {
      if (desktop) await desktop.writeSettings(text);
      else localStorage.setItem(LS_KEY, text);
    })
    .catch((e) => console.warn('환경설정 저장 실패', e));
  await chain;
}

/** 묶음 순서: 사용자 순서 → 나머지는 기본 순서 → 그 밖(사용자가 만든 분류) */
export function orderedCategories(s: AppSettings, templates: DeviceTemplate[]) {
  const all = [...new Set([...CATEGORY_ORDER, ...templates.map((t) => t.category)])];
  const first = s.categoryOrder.filter((c) => all.includes(c));
  return [...first, ...all.filter((c) => !first.includes(c))];
}

/** 팔레트·빠른 추가에 보일 장비. 내 장비는 숨길 수 없음(지우기만) */
export function visibleTemplates(s: AppSettings, templates: DeviceTemplate[]) {
  const hidT = new Set(s.hiddenTemplates);
  const hidC = new Set(s.hiddenCategories);
  return templates.filter((t) => t.user || t.category === USER_CATEGORY || (!hidT.has(t.key) && !hidC.has(t.category)));
}
