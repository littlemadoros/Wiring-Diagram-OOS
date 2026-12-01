/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 케이블 목록 CSV → 장비·포트·케이블
 * - 인코딩: UTF-8(BOM 포함) 또는 엑셀 기본 CSV(CP949/EUC-KR) 자동 판별
 * - 구분자: 쉼표 / 탭 / 세미콜론 자동 판별
 * - 필수 열: 출발 장비, 출발 포트, 도착 장비, 도착 포트 (나머지는 선택)
 * - 같은 이름의 장비가 이미 있으면 그 장비를 씀 (포트가 없으면 추가)
 */
import { SIGNAL_DEFS, signalDef } from '../signals';
import type { CableEdge, DeviceNode, Port } from '../types';
import { formatCableNo, maxCableNum } from './graph';
import { catalogOf, LANGS, tr } from '../i18n';

export function decodeText(bytes: Uint8Array): string {
  // 엑셀 "유니코드 텍스트" 저장 = UTF-16 (BOM 있음)
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^﻿/, '');
  } catch {
    return new TextDecoder('euc-kr').decode(bytes);
  }
}

/** RFC 4180 CSV (따옴표, 줄바꿈 포함 칸) */
export function parseCsv(text: string): string[][] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const count = (c: string) => firstLine.split(c).length - 1;
  const delim = [',', '\t', ';'].sort((a, b) => count(b) - count(a))[0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === delim) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim()));
}

const norm = (s: string) => s.toLowerCase().replace(/[\s_()\-.]/g, '');

const ALIASES: Record<string, string[]> = {
  cableNo: ['케이블번호', '케이블', '번호', 'cable', 'cableno', 'cableid', 'no'],
  signal: ['신호', '신호종류', 'signal', 'signaltype'],
  cableType: ['케이블종류', '종류', 'cabletype'],
  from: ['출발장비', '출발', 'from', 'source', 'fromdevice', 'sourcedevice'],
  fromPort: ['출발포트', 'fromport', 'sourceport'],
  connA: ['출발커넥터', 'fromconnector', 'connectora'],
  to: ['도착장비', '도착', 'to', 'destination', 'todevice', 'target'],
  toPort: ['도착포트', 'toport', 'destinationport', 'targetport'],
  connB: ['도착커넥터', 'toconnector', 'connectorb'],
  length: ['길이m', '길이', 'length', 'lengthm'],
  note: ['비고', '메모', 'note', 'notes', 'remark', 'remarks'],
};
// 다른 언어로 내보낸 케이블 목록 CSV도 읽음: 카탈로그에서 한국어 열 이름의 번역을 별칭에 더함
for (const l of LANGS)
  for (const [ko, v] of Object.entries(catalogOf(l.code) ?? {})) {
    const nk = norm(ko);
    for (const list of Object.values(ALIASES)) if (list.some((x) => norm(x) === nk)) list.push(norm(v));
  }

function mapHeader(header: string[]) {
  const idx: Partial<Record<keyof typeof ALIASES, number>> = {};
  header.forEach((h, i) => {
    const n = norm(h);
    for (const [key, list] of Object.entries(ALIASES)) {
      if (idx[key] === undefined && list.includes(n)) idx[key] = i;
    }
  });
  return idx;
}

/** "HDMI", "광", "HDMI→SDI (변환기 필요)" 등 → 신호 id. 없으면 포트 이름에서 추정 */
function toSignal(raw: string, ...hints: string[]): string {
  const v = raw.split('→')[0].trim();
  if (v) {
    const hit = SIGNAL_DEFS.find((s) => norm(s.id) === norm(v) || norm(s.label) === norm(v) || (!!s.ko && norm(s.ko) === norm(v)));
    return hit ? hit.id : v;
  }
  const hint = hints.join(' ').toUpperCase();
  const guess = SIGNAL_DEFS.find((s) => hint.includes(s.id.toUpperCase()));
  return guess?.id ?? 'HDMI';
}

export interface CsvImportResult {
  newNodes: DeviceNode[];
  /** 포트가 추가된 기존 장비 */
  updatedNodes: DeviceNode[];
  edges: CableEdge[];
  stats: { rows: number; created: number; reused: number; cables: number; skipped: { line: number; reason: string }[] };
}

export function importCableCsv(text: string, nodes: DeviceNode[], edges: CableEdge[], pageId: string, cableFloor = 0): CsvImportResult {
  const rows = parseCsv(text);
  if (rows.length < 2) throw new Error(tr('내용이 없습니다. 첫 줄은 열 이름, 둘째 줄부터 케이블입니다.'));
  const col = mapHeader(rows[0]);
  const missing = (['from', 'fromPort', 'to', 'toPort'] as const).filter((k) => col[k] === undefined);
  if (missing.length) {
    const names = { from: tr('출발 장비'), fromPort: tr('출발 포트'), to: tr('도착 장비'), toPort: tr('도착 포트') };
    throw new Error(tr('필수 열이 없습니다: {0}\n첫 줄 열 이름: {1}', { 0: missing.map((k) => names[k]).join(', '), 1: rows[0].join(' | ') }));
  }
  const get = (r: string[], k: keyof typeof ALIASES) => (col[k] === undefined ? '' : (r[col[k]!] ?? '').trim());

  const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  // 장비 작업본 (이름 → 노드)
  const work = new Map<string, DeviceNode>();
  for (const n of nodes) if (!work.has(n.data.name.trim())) work.set(n.data.name.trim(), structuredClone(n));
  const created = new Set<string>();
  const touched = new Set<string>();
  const usedNos = new Set(edges.map((e) => e.data?.cableNo));
  let autoNo = maxCableNum(edges, cableFloor);
  // 입력 포트와 양방향(IO) 포트는 케이블 1개만
  const occupied = new Set(edges.flatMap((e) => [`${e.target}|${e.targetHandle}`, `${e.source}|${e.sourceHandle}`]));
  const out: CableEdge[] = [];
  const skipped: { line: number; reason: string }[] = [];

  const device = (name: string) => {
    let n = work.get(name);
    if (!n) {
      n = { id: uid('n'), type: 'device', position: { x: 0, y: 0 }, data: { name, model: '', location: '', category: '가져옴', ports: [], pageId } };
      work.set(name, n);
      created.add(n.id);
    }
    return n;
  };
  const port = (n: DeviceNode, name: string, dir: 'in' | 'out', signal: string): Port => {
    // 같은 방향 또는 양방향(IO) 포트 중 이름이 같은 것
    const found = n.data.ports.find((p) => (p.dir === dir || p.dir === 'io') && norm(p.name) === norm(name));
    if (found) return found;
    const p: Port = { id: uid(dir), name, dir, signal };
    n.data.ports.push(p);
    if (!created.has(n.id)) touched.add(n.id);
    return p;
  };

  rows.slice(1).forEach((r, i) => {
    const line = i + 2;
    const fromName = get(r, 'from');
    const toName = get(r, 'to');
    if (!fromName || !toName) return skipped.push({ line, reason: tr('출발/도착 장비 이름 없음') });
    if (fromName === toName) return skipped.push({ line, reason: tr('출발과 도착이 같은 장비') });
    const signal = toSignal(get(r, 'signal'), get(r, 'fromPort'), get(r, 'toPort'));
    const def = signalDef(signal);
    const src = device(fromName);
    const dst = device(toName);
    const sp = port(src, get(r, 'fromPort') || `${def.label} OUT ${src.data.ports.filter((p) => p.dir === 'out').length + 1}`, 'out', signal);
    const tp = port(dst, get(r, 'toPort') || `${def.label} IN ${dst.data.ports.filter((p) => p.dir === 'in').length + 1}`, 'in', signal);
    if (occupied.has(`${dst.id}|${tp.id}`)) return skipped.push({ line, reason: tr('{0} {1}에 이미 케이블이 있음', { 0: toName, 1: tp.name }) });
    if (sp.dir === 'io' && occupied.has(`${src.id}|${sp.id}`)) return skipped.push({ line, reason: tr('{0} {1}(양방향)에 이미 케이블이 있음', { 0: fromName, 1: sp.name }) });
    occupied.add(`${dst.id}|${tp.id}`);
    if (sp.dir === 'io') occupied.add(`${src.id}|${sp.id}`);

    let no = get(r, 'cableNo');
    if (!no || usedNos.has(no)) no = formatCableNo(++autoNo);
    usedNos.add(no);
    // "3m", "1.5", "1,5"(소수점 쉼표) 모두 허용
    const len = parseFloat(get(r, 'length').replace(',', '.').replace(/[^\d.]/g, ''));
    out.push({
      id: uid('e'),
      source: src.id,
      sourceHandle: sp.id,
      target: dst.id,
      targetHandle: tp.id,
      data: {
        cableNo: no,
        signal,
        cableType: get(r, 'cableType') || def.cableTypes[0] || '',
        connectorA: get(r, 'connA') || def.connector,
        connectorB: get(r, 'connB') || def.connector,
        lengthM: Number.isFinite(len) ? len : null,
        note: get(r, 'note'),
      },
    });
  });

  const all = [...work.values()];
  const newNodes = all.filter((n) => created.has(n.id));
  // 처음 위치: 격자 (이후 자동 정렬)
  newNodes.forEach((n, i) => (n.position = { x: (i % 5) * 240, y: Math.floor(i / 5) * 180 }));
  return {
    newNodes,
    updatedNodes: all.filter((n) => touched.has(n.id)),
    edges: out,
    stats: { rows: rows.length - 1, created: newNodes.length, reused: new Set(out.flatMap((e) => [e.source, e.target]).filter((id) => !created.has(id))).size, cables: out.length, skipped },
  };
}
