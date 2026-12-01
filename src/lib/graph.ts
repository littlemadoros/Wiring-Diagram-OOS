/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { signalDef } from '../signals';
import type { CableEdge, DeviceNode, Page, Rack } from '../types';
import { rackLabel } from './racks';
import type { ElecReport, PinRow, WireRow } from './electrical';
import { tr } from '../i18n';

/** 케이블 번호의 첫 숫자 묶음 (C-012 → 12, C-005-A → 5). 숫자가 없으면 0 */
export const cableNum = (no: string | undefined) => {
  const m = String(no ?? '').match(/\d+/);
  const n = m ? Number(m[0]) : 0;
  return Number.isFinite(n) && n < 1e6 ? n : 0;
};

/** CSV 칸: 따옴표 처리 + 엑셀 수식으로 실행되지 않게 (=, +, @, 탭 등으로 시작하면 ' 붙임) */
export const csvCell = (v: string) => {
  const safe = /^[=+@\t\r]/.test(v) || /^-[^\d\s]/.test(v) ? `'${v}` : v;
  return `"${safe.replace(/"/g, '""')}"`;
};

export const formatCableNo = (n: number) => `C-${String(n).padStart(3, '0')}`;

/** 다음 케이블 번호. floor: 같은 프로젝트의 다른 도면이 이미 쓴 가장 큰 번호 (v1.27) */
export function nextCableNo(edges: CableEdge[], floor = 0) {
  return formatCableNo(maxCableNum(edges, floor) + 1);
}

export const maxCableNum = (edges: CableEdge[], floor = 0) => edges.reduce((m, e) => Math.max(m, cableNum(e.data?.cableNo)), floor);

export const formatLength = (m: number | null | undefined) =>
  m == null ? '' : `${Number.isInteger(m) ? m : m.toFixed(1)}m`;

export interface CableRow {
  id: string;
  cableNo: string;
  signal: string;
  signalLabel: string;
  cableType: string;
  from: string;
  fromPort: string;
  connectorA: string;
  to: string;
  toPort: string;
  connectorB: string;
  lengthM: number | null;
  note: string;
  /** 도착 포트 신호가 다르면 그 신호 (변환기 필요) */
  mismatch: string | null;
  verify: boolean;
  /** 출발/도착 장비가 다른 페이지면 각 페이지 이름 */
  fromPage: string;
  toPage: string;
  crossPage: boolean;
  /** 길이가 축척 추정값 (v1.30) */
  lengthEst?: boolean;
}

/** 케이블 양 끝 포트의 신호가 다른지: 다르면 도착 포트 신호, 같으면 null */
export function cableMismatch(e: CableEdge, nodes: DeviceNode[]): string | null {
  const t = nodes.find((n) => n.id === e.target)?.data.ports.find((p) => p.id === e.targetHandle);
  // 단자대 포트는 어떤 신호든 받음
  if (!t || !e.data || t.signal === 'TERM' || e.data.signal === 'TERM') return null;
  return t.signal !== e.data.signal ? t.signal : null;
}

export function cableRows(nodes: DeviceNode[], edges: CableEdge[], pages: Page[] = []): CableRow[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const pageName = (nodeId: string) => pages.find((p) => p.id === byId.get(nodeId)?.data.pageId)?.name ?? '';
  const portName = (nodeId: string, handle?: string | null) =>
    byId.get(nodeId)?.data.ports.find((p) => p.id === handle)?.name ?? handle ?? '';
  return edges
    .map((e) => {
      const d = e.data!;
      return {
        id: e.id,
        cableNo: d.cableNo,
        signal: d.signal,
        signalLabel: signalDef(d.signal).label,
        cableType: d.cableType ?? '',
        from: byId.get(e.source)?.data.name ?? e.source,
        fromPort: portName(e.source, e.sourceHandle),
        connectorA: d.connectorA ?? '',
        to: byId.get(e.target)?.data.name ?? e.target,
        toPort: portName(e.target, e.targetHandle),
        connectorB: d.connectorB ?? '',
        lengthM: d.lengthM ?? null,
        lengthEst: d.lengthEst || undefined,
        note: d.note ?? '',
        mismatch: cableMismatch(e, nodes),
        verify: !!d.verify,
        fromPage: pageName(e.source),
        toPage: pageName(e.target),
        crossPage: byId.get(e.source)?.data.pageId !== byId.get(e.target)?.data.pageId,
      };
    })
    .sort((a, b) => a.cableNo.localeCompare(b.cableNo, 'ko', { numeric: true }));
}

/** 케이블 수량·길이 합계 (신호별) */
export function cableTotals(rows: CableRow[]) {
  const by = new Map<string, { signal: string; label: string; count: number; lengthM: number; unknown: number }>();
  for (const r of rows) {
    const t = by.get(r.signal) ?? { signal: r.signal, label: r.signalLabel, count: 0, lengthM: 0, unknown: 0 };
    t.count += 1;
    if (r.lengthM == null) t.unknown += 1;
    else t.lengthM += r.lengthM;
    by.set(r.signal, t);
  }
  const bySignal = [...by.values()].sort((a, b) => b.count - a.count);
  return {
    count: rows.length,
    lengthM: bySignal.reduce((s, t) => s + t.lengthM, 0),
    unknown: bySignal.reduce((s, t) => s + t.unknown, 0),
    bySignal,
  };
}

export function rowsToCsv(rows: CableRow[]) {
  const head = [tr('케이블번호'), tr('신호'), tr('케이블 종류'), tr('출발 장비'), tr('출발 포트'), tr('출발 커넥터'), tr('도착 장비'), tr('도착 포트'), tr('도착 커넥터'), tr('길이(m)'), tr('비고'), tr('현장 확인')];
  const esc = csvCell;
  const body = rows.map((r) =>
    [r.cableNo, r.mismatch ? tr('{0}→{1} (변환기 필요)', { 0: r.signalLabel, 1: signalDef(r.mismatch).label }) : r.signalLabel, r.cableType, r.from, r.fromPort, r.connectorA, r.to, r.toPort, r.connectorB, r.lengthM == null ? '' : String(r.lengthM), r.note, r.verify ? tr('필요') : '']
      .map(esc)
      .join(','),
  );
  // BOM: 엑셀에서 한글 깨짐 방지
  return '\uFEFF' + [head.map(esc).join(','), ...body].join('\r\n');
}

// ── 장비 목록 ─────────────────────────────────

export interface DeviceRow {
  id: string;
  name: string;
  model: string;
  category: string;
  location: string;
  rack: string;
  assetNo: string;
  serial: string;
  ip: string;
  powerW: number | null;
  ports: number;
  page: string;
  partNo: string;
  firmware: string;
}

export function deviceRows(nodes: DeviceNode[], racks: Rack[], pages: Page[] = []): DeviceRow[] {
  return nodes
    .map((n) => ({
      id: n.id,
      name: n.data.name,
      model: n.data.model,
      category: n.data.category,
      location: n.data.location,
      rack: rackLabel(n, racks),
      assetNo: n.data.assetNo ?? '',
      serial: n.data.serial ?? '',
      ip: n.data.ip ?? '',
      powerW: n.data.powerW ?? null,
      ports: n.data.ports.length,
      page: pages.find((p) => p.id === n.data.pageId)?.name ?? '',
      partNo: n.data.partNo ?? '',
      firmware: n.data.firmware ?? '',
    }))
    .sort((a, b) => a.category.localeCompare(b.category, 'ko') || a.name.localeCompare(b.name, 'ko', { numeric: true }));
}

/** 장비 수량·전원 합계 + 모델별 수량(BOM) */
export function deviceTotals(rows: DeviceRow[]) {
  const bom = new Map<string, { model: string; name: string; count: number }>();
  for (const r of rows) {
    const key = `${r.model}|${r.category}`;
    const b = bom.get(key) ?? { model: r.model, name: r.name, count: 0 };
    b.count += 1;
    bom.set(key, b);
  }
  return {
    count: rows.length,
    powerW: rows.reduce((s, r) => s + (r.powerW ?? 0), 0),
    powerUnknown: rows.filter((r) => r.powerW == null).length,
    bom: [...bom.values()].sort((a, b) => b.count - a.count || a.model.localeCompare(b.model)),
  };
}

export function devicesToCsv(rows: DeviceRow[]) {
  const head = [tr('장비명'), tr('모델'), tr('부품번호'), tr('펌웨어'), tr('분류'), tr('페이지'), tr('설치 위치'), tr('랙 위치'), tr('자산번호'), tr('시리얼'), 'IP', tr('소비전력(W)'), tr('포트 수')];
  const esc = csvCell;
  const body = rows.map((r) =>
    [r.name, r.model, r.partNo, r.firmware, r.category, r.page, r.location, r.rack, r.assetNo, r.serial, r.ip, r.powerW == null ? '' : String(r.powerW), String(r.ports)].map(esc).join(','),
  );
  return '\uFEFF' + [head.map(esc).join(','), ...body].join('\r\n');
}

export function download(filename: string, content: string | Blob, type = 'application/octet-stream') {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ── 전기 점검·핀맵 CSV ────────────────────────────

export function elecToCsv(r: ElecReport, levelLabel: (l: 'error' | 'warn' | 'info') => string, verdictLabel: (v: 'ok' | 'warn' | 'error' | 'unknown') => string) {
  const line = (cells: (string | number | null | undefined)[]) => cells.map((c) => csvCell(c == null ? '' : String(c))).join(',');
  const out = [
    line([tr('[전원 회로]')]),
    line([tr('장비'), tr('출력 포트'), tr('전원'), tr('공급 정격(A)'), tr('보호 장치'), tr('부하 수'), tr('부하 합계(A)'), tr('전류 미입력'), tr('사용률(%)'), tr('판정')]),
    ...r.circuits.map((c) => line([c.device, c.port, c.elec, c.ratedA, c.protect, c.loads, c.loadA + (c.est ? tr(' (추정)') : ''), c.unknown || '', c.usage, verdictLabel(c.verdict)])),
    '',
    line([tr('[점검 결과]')]),
    line([tr('구분'), tr('항목'), tr('내용')]),
    ...r.issues.map((i) => line([levelLabel(i.level), i.kind, i.msg])),
    '',
    line([tr('[신호 변환기]')]),
    line([tr('장비'), tr('모델'), tr('입력'), tr('출력')]),
    ...r.converters.map((c) => line([c.device, c.model, c.from.join(' / '), c.to.join(' / ')])),
  ];
  return '\uFEFF' + out.join('\r\n');
}

export function pinmapToCsv(pins: PinRow[], wires: WireRow[]) {
  const line = (cells: string[]) => cells.map(csvCell).join(',');
  return (
    '\uFEFF' +
    [
      line([tr('[핀맵]')]),
      line([tr('장비'), tr('포트'), tr('커넥터'), tr('커넥터 부품'), tr('핀'), tr('신호·기능'), tr('선 색'), tr('비고'), tr('연결 끝')]),
      ...pins.map((p) => line([p.device, p.port, p.connector, p.part, p.pin, p.name, p.wire, p.note, p.ends])),
      '',
      line([tr('[결선표·하네스 결선]')]),
      line([tr('구분'), tr('케이블·하네스'), tr('선 번호'), tr('출발'), tr('도착'), tr('출발 핀'), tr('도착 핀'), tr('선 색'), tr('전선 굵기'), tr('신호·비고')]),
      ...wires.map((w) => line([w.kind === 'harness' ? tr('하네스') : tr('케이블'), w.cableNo, w.mark, w.from, w.to, w.a, w.b, w.color, w.gauge, w.note])),
    ].join('\r\n')
  );
}

// ── 단자도 CSV ──────────────────────────────────
export function terminalsToCsv(rows: { strip: string; terminal: string; name: string; a: string[]; bridge: string; b: string[]; note: string }[]) {
  const line = (cells: string[]) => cells.map(csvCell).join(',');
  return '\uFEFF' + [line([tr('단자대'), tr('단자'), tr('신호·기능'), tr('외부측'), tr('점퍼'), tr('내부측'), tr('비고')]), ...rows.map((r) => line([r.strip, r.terminal, r.name, r.a.join(' / '), r.bridge, r.b.join(' / '), r.note]))].join('\r\n');
}
