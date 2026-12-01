/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 3D 설치도·테이블 종류 데이터 보존 (공개판)
 *
 * 3D 설치도 화면은 Pro판 기능입니다. 공개판은 Pro판에서 만든 도면·설정·라이브러리 묶음에 들어 있는
 * 3D 데이터를 해석하지 않고 그대로 보존합니다 (열고 저장해도 사라지지 않게).
 * - 장면(scenes): 지워진 장비를 가리키는 배치만 뺌
 * - 테이블 종류(tableTypes): id·이름만 확인하고 나머지는 그대로
 */
import { tr } from '../i18n';
import type { Scene, TableType } from '../types';

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** 파일에서 읽은 장면: 모양은 그대로, 없는 장비를 가리키는 배치만 뺌 */
export function cleanScenes(list: unknown, nodeIds: Set<string>): Scene[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: Scene[] = [];
  for (const raw of list) {
    if (!isObj(raw) || typeof raw.id !== 'string' || seen.has(raw.id)) continue;
    seen.add(raw.id);
    const items = (Array.isArray(raw.items) ? raw.items : []).filter((p) => isObj(p) && typeof p.nodeId === 'string' && nodeIds.has(p.nodeId));
    out.push({ ...(raw as unknown as Scene), items: items as unknown as Scene['items'], cameras: (Array.isArray(raw.cameras) ? raw.cameras : []) as Scene['cameras'] });
  }
  return out;
}

/** 배선도에서 장비를 지우면 장면 배치에서도 뺌 */
export function pruneScenes(scenes: Scene[], nodeIds: Set<string>): Scene[] {
  let changed = false;
  const out = scenes.map((s) => {
    const items = s.items.filter((p) => nodeIds.has(p.nodeId));
    if (items.length === s.items.length) return s;
    changed = true;
    return { ...s, items };
  });
  return changed ? out : scenes;
}

/** 등록한 테이블 종류: id·이름이 있는 것만, 내용은 그대로 */
export function cleanTableTypes(v: unknown): TableType[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: TableType[] = [];
  for (const t of v) {
    if (!isObj(t) || typeof t.id !== 'string' || !t.id || seen.has(t.id) || typeof t.name !== 'string' || !t.name.trim()) continue;
    seen.add(t.id);
    out.push(t as unknown as TableType);
  }
  return out;
}

// ── 테이블 종류 파일 (.wdtable) ──
const TT_FILE_KIND = 'wiring-diagram-table-types';
export const TABLE_FILE_EXT = 'wdtable';

export function tableTypesToFile(list: TableType[]) {
  return JSON.stringify({ kind: TT_FILE_KIND, version: 1, exported: new Date().toISOString(), types: list }, null, 1);
}

export function parseTableTypesFile(text: string): TableType[] {
  let raw: { kind?: unknown; types?: unknown };
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error(tr('테이블 종류 파일을 읽을 수 없습니다 (JSON 아님)'));
  }
  if (raw?.kind !== TT_FILE_KIND) throw new Error(tr('테이블 종류 파일이 아닙니다'));
  const list = cleanTableTypes(raw.types);
  if (!list.length) throw new Error(tr('파일에 가져올 테이블 종류가 없습니다'));
  return list;
}

export const newTableTypeId = () => `tt-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** 가져오기 합치기: 같은 id는 덮어쓰기 또는 새 id로, 같은 이름은 "(가져옴)"을 붙임 */
export function mergeTableTypes(cur: TableType[], incoming: TableType[], overwrite: boolean): { list: TableType[]; added: number; replaced: number } {
  const list = [...cur];
  let added = 0, replaced = 0;
  const names = () => new Set(list.map((t) => t.name));
  for (const t0 of incoming) {
    let t = t0;
    const i = list.findIndex((x) => x.id === t.id);
    if (i >= 0 && overwrite) {
      list[i] = t;
      replaced++;
      continue;
    }
    if (i >= 0) t = { ...t, id: newTableTypeId() };
    let name = t.name;
    for (let k = 1; names().has(name); k++) name = tr('{0} (가져옴{1})', { 0: t.name, 1: k > 1 ? ` ${k}` : '' });
    list.push({ ...t, name });
    added++;
  }
  return { list, added, replaced };
}
