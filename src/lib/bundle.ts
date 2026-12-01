/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 장비 라이브러리 묶음 파일 (.wdlib)
 * 내 장비 템플릿 · 장비 규격 · 커넥터 · 3D 테이블 종류를 파일 하나로 주고받음 (새 PC 세팅, 현장 간 맞추기).
 * 가져올 때는 무엇이 추가·변경되는지 먼저 보여 주고, 바뀐 항목은 덮어쓸지 지금 것을 둘지 고름.
 * 예전 단일 파일(템플릿·규격·커넥터·테이블 종류 파일)도 같은 창에서 가져올 수 있음.
 */
import { connectorsToFile, mergeConnectors, parseConnectorFile } from './connectors';
import { mergeTemplates, parseTemplateFile, templatesToFile } from './library';
import { cleanSpecInfo, mergeSpecs, parseSpecFile, prune, specsToFile } from './specs';
import { cleanTableTypes, mergeTableTypes, parseTableTypesFile } from './scenes';
import type { DeviceTemplate } from '../templates';
import type { ConnectorDef, DeviceSpec, TableType } from '../types';
import { tr } from '../i18n';

export const BUNDLE_KIND = 'wiring-diagram-library';
export const BUNDLE_EXT = 'wdlib';

export const BUNDLE_PARTS = ['templates', 'specs', 'connectors', 'tableTypes'] as const;
export type BundlePart = (typeof BUNDLE_PARTS)[number];
export const PART_LABEL: Record<BundlePart, string> = {
  templates: tr('내 장비 템플릿 (예전 형식)'),
  specs: tr('장비 라이브러리'),
  connectors: tr('커넥터'),
  tableTypes: tr('3D 테이블 종류'),
};

/** 라이브러리 내용 (지금 PC 것 또는 파일에서 읽은 것) */
export interface LibraryContent {
  templates: DeviceTemplate[];
  specs: DeviceSpec[];
  connectors: ConnectorDef[];
  tableTypes: TableType[];
}

export interface BundleInfo {
  /** 만든 때 (ISO) */
  createdAt: string;
  /** 만든 프로그램 (예: 장비 배선도 Pro 1.24.0) */
  app: string;
  note: string;
  /** 예전 단일 파일이면 그 종류 */
  legacy?: BundlePart;
}

export interface LibraryBundle extends LibraryContent {
  info: BundleInfo;
}

const EMPTY: LibraryContent = { templates: [], specs: [], connectors: [], tableTypes: [] };

/** 묶음 파일 만들기 (고른 종류만) */
/** 구매 정보(공급사·단가) 뺀 규격 (외부 업체에 줄 때) */
export const withoutPurchase = (specs: DeviceSpec[]) =>
  specs.map((s) => {
    if (!s.info || (s.info.supplier == null && s.info.price == null)) return s;
    const { supplier: _s, price: _p, ...info } = s.info;
    const { info: _i, ...rest } = s;
    return Object.keys(info).length ? { ...rest, info } : rest;
  });

export function bundleToFile(c: LibraryContent, parts: Iterable<BundlePart>, info: { app: string; note?: string; now?: Date; noPurchase?: boolean }) {
  const on = new Set(parts);
  return JSON.stringify(
    {
      kind: BUNDLE_KIND,
      version: 1,
      createdAt: (info.now ?? new Date()).toISOString(),
      app: info.app,
      note: info.note ?? '',
      templates: on.has('templates') ? c.templates : [],
      specs: on.has('specs') ? (info.noPurchase ? withoutPurchase(c.specs) : c.specs) : [],
      connectors: on.has('connectors') ? c.connectors.filter((x) => !x.builtin) : [],
      tableTypes: on.has('tableTypes') ? c.tableTypes : [],
    },
    null,
    1,
  );
}

/**
 * 묶음 파일 읽기. 각 종류는 원래 파일 읽기와 같은 검사를 거침 (망가진 항목은 빠짐).
 * 예전 단일 파일도 받아서 그 종류만 들어 있는 묶음으로 돌려줌
 */
export function parseBundle(text: string): LibraryBundle {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error(tr('라이브러리 파일을 읽을 수 없습니다 (JSON 아님)'));
  }
  const kind = raw?.kind;
  const legacy = (part: BundlePart, c: Partial<LibraryContent>): LibraryBundle => ({ ...EMPTY, ...c, info: { createdAt: '', app: '', note: '', legacy: part } });
  if (kind === 'wiring-diagram-templates') return legacy('templates', { templates: parseTemplateFile(text) });
  if (kind === 'wiring-diagram-specs') return legacy('specs', { specs: parseSpecFile(text) });
  if (kind === 'wiring-diagram-connectors') return legacy('connectors', { connectors: parseConnectorFile(text) });
  if (kind === 'wiring-diagram-table-types') return legacy('tableTypes', { tableTypes: parseTableTypesFile(text) });
  if (kind !== BUNDLE_KIND) throw new Error(tr('장비 라이브러리 파일(.wdlib)이 아닙니다.'));
  const arr = (k: string) => (Array.isArray(raw[k]) ? (raw[k] as unknown[]) : []);
  return {
    templates: parseTemplateFile(templatesToFile(arr('templates') as DeviceTemplate[])),
    specs: parseSpecFile(specsToFile(arr('specs') as DeviceSpec[])),
    connectors: parseConnectorFile(connectorsToFile(arr('connectors') as ConnectorDef[])),
    tableTypes: cleanTableTypes(arr('tableTypes')),
    info: {
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
      app: typeof raw.app === 'string' ? raw.app : '',
      note: typeof raw.note === 'string' ? raw.note.slice(0, 2000) : '',
    },
  };
}

// ── 미리보기 ────────────────────────────────────

export interface PartPreview {
  /** 지금 없는 것 */
  added: string[];
  /** 있는데 내용이 다른 것 */
  changed: string[];
  /** 똑같은 것 */
  same: number;
  /** 덮어쓰기/지금 것 유지를 골라야 하는 수 (규격은 기종 코드만 같은 것) */
  conflicts?: number;
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const tplSig = (t: DeviceTemplate) => `${t.defaults.name}|${t.defaults.model}`;
const tplLabel = (t: DeviceTemplate) => [t.defaults.name, t.defaults.model].filter(Boolean).join(' · ') || t.key;
const stripKey = (t: DeviceTemplate) => ({ ...t, key: '' });
const stripId = <T extends { id: string }>(x: T) => ({ ...x, id: '' });

/** 가져오면 종류별로 무엇이 추가·변경되는지 */
export function previewBundle(cur: LibraryContent, b: LibraryContent): Record<BundlePart, PartPreview> {
  // 템플릿: 이름+모델이 같으면 같은 장비
  const tCur = new Map(cur.templates.map((t) => [tplSig(t), t]));
  const templates: PartPreview = { added: [], changed: [], same: 0 };
  for (const t of b.templates) {
    const o = tCur.get(tplSig(t));
    if (!o) templates.added.push(tplLabel(t));
    else if (!sameJson(stripKey(o), stripKey(t))) templates.changed.push(tplLabel(t));
    else templates.same++;
  }
  // 규격: id가 같으면 같은 기종(없는 버전이 있으면 변경, 버전은 늘 추가로 합쳐짐).
  // id가 달라도 기종 코드가 같으면 같은 기종 (다른 PC에서 따로 등록한 같은 모델)
  const specs: PartPreview = { added: [], changed: [], same: 0 };
  for (const m of matchSpecs(cur.specs, b.specs)) {
    const label = m.top.title || m.top.name || m.top.id;
    if (m.kind === 'new') specs.added.push(`${label} v${m.top.ver}`);
    else if (m.kind === 'versions') {
      if (m.fresh.length) specs.changed.push(`${label} v${m.mineTop!.ver} → v${Math.max(...m.fresh.map((s) => s.ver))}`);
      else specs.same++;
    } else if (m.differs) {
      specs.changed.push(tr('{0} (기종 코드 {1}, 다른 PC에서 등록)', { 0: label, 1: m.top.info?.code }));
      specs.conflicts = (specs.conflicts ?? 0) + 1;
    }
    else specs.same++;
  }
  // 커넥터: 이름이 같으면 같은 것
  const cCur = new Map(cur.connectors.filter((c) => !c.builtin).map((c) => [c.name, c]));
  const connectors: PartPreview = { added: [], changed: [], same: 0 };
  for (const c of b.connectors) {
    const o = cCur.get(c.name);
    if (!o) connectors.added.push(c.name);
    else if (!sameJson(stripId(o), stripId(c))) connectors.changed.push(c.name);
    else connectors.same++;
  }
  // 테이블 종류: id가 같으면 같은 종류
  const ttCur = new Map(cur.tableTypes.map((t) => [t.id, t]));
  const tableTypes: PartPreview = { added: [], changed: [], same: 0 };
  for (const t of b.tableTypes) {
    const o = ttCur.get(t.id);
    if (!o) tableTypes.added.push(t.name);
    else if (!sameJson(o, t)) tableTypes.changed.push(t.name);
    else tableTypes.same++;
  }
  return { templates, specs, connectors, tableTypes };
}

// ── 합치기 ──────────────────────────────────────

export interface ApplyResult {
  next: LibraryContent;
  /** 종류별 추가·덮어씀 수 */
  counts: Record<BundlePart, { added: number; replaced: number }>;
}

/**
 * 가져오기: 고른 종류만, 없는 것은 추가.
 * overwrite = 바뀐 항목을 가져온 것으로 덮어씀 (아니면 지금 것 유지).
 * 규격은 버전으로 쌓이므로 늘 없는 버전만 추가 (지금 버전은 지워지지 않음)
 */
export function applyBundle(cur: LibraryContent, b: LibraryContent, parts: Iterable<BundlePart>, overwrite: boolean): ApplyResult {
  const on = new Set(parts);
  const counts = Object.fromEntries(BUNDLE_PARTS.map((p) => [p, { added: 0, replaced: 0 }])) as ApplyResult['counts'];
  const next: LibraryContent = { ...cur };
  const pv = previewBundle(cur, b);

  if (on.has('templates')) {
    const tCur = new Map(cur.templates.map((t) => [tplSig(t), t]));
    const take = b.templates.filter((t) => {
      const o = tCur.get(tplSig(t));
      return !o || (overwrite && !sameJson(stripKey(o), stripKey(t)));
    });
    next.templates = mergeTemplates(cur.templates, take);
    counts.templates = { added: pv.templates.added.length, replaced: overwrite ? pv.templates.changed.length : 0 };
  }
  if (on.has('specs')) {
    let list = cur.specs;
    let replaced = 0;
    for (const m of matchSpecs(cur.specs, b.specs)) {
      if (m.kind === 'new' || m.kind === 'versions') {
        list = mergeSpecs(list, m.list).list;
        if (m.kind === 'versions' && m.fresh.length) replaced++;
      } else if (m.differs && overwrite) {
        // 같은 기종 코드: 가져온 내용을 지금 기종의 새 버전으로 (id는 지금 것)
        list = [...list, { ...m.top, id: m.mineTop!.id, ver: m.mineTop!.ver + 1 }];
        replaced++;
      }
    }
    next.specs = prune(list);
    counts.specs = { added: pv.specs.added.length, replaced };
  }
  if (on.has('connectors')) {
    const mine = cur.connectors.filter((c) => !c.builtin);
    const cCur = new Map(mine.map((c) => [c.name, c]));
    const take = b.connectors.filter((c) => {
      const o = cCur.get(c.name);
      return !o || (overwrite && !sameJson(stripId(o), stripId(c)));
    });
    next.connectors = mergeConnectors(mine, take);
    counts.connectors = { added: pv.connectors.added.length, replaced: overwrite ? pv.connectors.changed.length : 0 };
  }
  if (on.has('tableTypes')) {
    const ttCur = new Map(cur.tableTypes.map((t) => [t.id, t]));
    // 똑같은 것은 건너뜀 (안 그러면 "(가져옴)" 사본이 생김), 바뀐 것은 덮어쓸 때만
    const take = b.tableTypes.filter((t) => {
      const o = ttCur.get(t.id);
      return !o || (overwrite && !sameJson(o, t));
    });
    next.tableTypes = mergeTableTypes(cur.tableTypes, take, true).list;
    counts.tableTypes = { added: pv.tableTypes.added.length, replaced: overwrite ? pv.tableTypes.changed.length : 0 };
  }
  return { next, counts };
}

/** 지금 라이브러리 수 (내보내기 창 표시) */
export function contentCounts(c: LibraryContent) {
  return {
    templates: c.templates.length,
    specs: new Set(c.specs.map((s) => s.id)).size,
    connectors: c.connectors.filter((x) => !x.builtin).length,
    tableTypes: c.tableTypes.length,
  };
}

/** 가져올 규격을 지금 라이브러리와 짝짓기: 같은 id / 같은 기종 코드 / 새 기종 */
function matchSpecs(cur: DeviceSpec[], incoming: DeviceSpec[]) {
  const byId = new Map<string, DeviceSpec[]>();
  for (const s of incoming) byId.set(s.id, [...(byId.get(s.id) ?? []), s]);
  const top = (l: DeviceSpec[]) => l.reduce((a, s) => (s.ver > a.ver ? s : a));
  const mineById = new Map<string, DeviceSpec[]>();
  for (const s of cur) mineById.set(s.id, [...(mineById.get(s.id) ?? []), s]);
  const mineByCode = new Map<string, DeviceSpec>();
  for (const l of mineById.values()) {
    const t = top(l);
    if (t.info?.code) mineByCode.set(t.info.code.toUpperCase(), t);
  }
  // 버전·날짜는 빼고 내용만 비교
  const content = (s: DeviceSpec) => JSON.stringify({ t: s.title, n: s.name, m: s.maker ?? '', o: s.note ?? '', d: s.data, i: cleanSpecInfo(s.info) ?? {} });
  return [...byId.entries()].map(([id, list]) => {
    const t = top(list);
    const mine = mineById.get(id);
    if (mine) {
      const have = new Set(mine.map((s) => s.ver));
      return { kind: 'versions' as const, list, top: t, mineTop: top(mine), fresh: list.filter((s) => !have.has(s.ver)), differs: false };
    }
    const sameCode = t.info?.code ? mineByCode.get(t.info.code.toUpperCase()) : undefined;
    if (sameCode) return { kind: 'code' as const, list, top: t, mineTop: sameCode, fresh: [], differs: content({ ...t, info: { ...t.info } }) !== content(sameCode) };
    return { kind: 'new' as const, list, top: t, mineTop: undefined, fresh: list, differs: false };
  });
}
