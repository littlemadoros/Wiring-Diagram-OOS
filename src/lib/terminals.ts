/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 단자대
 * - 장비 하나 = 단자대 하나 (예: X1). 포트 2개: 외부측(현장·장비 쪽), 내부측(패널 쪽)
 * - 포트의 핀 = 단자 번호. 외부측 n번 ↔ 내부측 n번은 같은 단자라 통함
 * - 점퍼(브리지)로 묶은 단자끼리도 통함
 * - 다심 케이블은 결선표로 "장비 핀 → 단자 번호"를 적음 (단자대 포트에는 케이블 여러 개 가능)
 */
import { TERM } from '../signals';
import type { CableEdge, DeviceNode, PinDef, Port, TerminalStrip } from '../types';
import { tr } from '../i18n';

export const TB_A = 'tb-a';
export const TB_B = 'tb-b';

export const isTerminal = (n?: DeviceNode) => !!n?.data.terminal;
/** 하네스·단자대처럼 안에서 핀끼리 이어지는 장비 */
export const isPassive = (n?: DeviceNode) => !!(n?.data.harness || n?.data.terminal);

/** 단자 수에 맞춰 두 포트의 핀 목록을 만듦 (적어 둔 단자 이름·비고는 유지) */
export function terminalPorts(t: TerminalStrip, old: Port[] = []): Port[] {
  const prev = new Map((old.find((p) => p.id === TB_A)?.pins ?? []).map((p) => [p.pin, p]));
  const pins: PinDef[] = Array.from({ length: Math.max(1, t.count) }, (_, i) => {
    const o = prev.get(String(i + 1));
    return { pin: String(i + 1), name: o?.name ?? '', ...(o?.note ? { note: o.note } : {}) };
  });
  const keep = (id: string) => old.find((p) => p.id === id);
  return [
    { ...keep(TB_A), id: TB_A, name: tr('{0} 외부측', { 0: t.prefix }), dir: 'io', signal: TERM, side: 'left', connector: '단자대', pins },
    { ...keep(TB_B), id: TB_B, name: tr('{0} 내부측', { 0: t.prefix }), dir: 'io', signal: TERM, side: 'right', connector: '단자대', pins: pins.map((p) => ({ ...p })) },
  ];
}

/**
 * 점퍼 입력 → 단자 묶음.
 * 묶음은 ; 로 구분. 묶음 안은 범위(1-3) 또는 목록(5,6,7).
 * 범위만 쉼표로 늘어놓으면 각각 묶음: "1-2, 5-7" → [["1","2"],["5","6","7"]]
 */
export function parseBridges(text: string): string[][] {
  const range = (g: string) => {
    const m = g.trim().match(/^(\d+)\s*[-~]\s*(\d+)$/);
    if (!m) return null;
    const [a, b] = [Number(m[1]), Number(m[2])].sort((x, y) => x - y);
    return Array.from({ length: b - a + 1 }, (_, i) => String(a + i));
  };
  const groups: string[][] = [];
  for (const part of text.split(/[;/\n]/).map((x) => x.trim()).filter(Boolean)) {
    const items = part.split(',').map((x) => x.trim()).filter(Boolean);
    if (items.length > 1 && items.every((x) => range(x))) items.forEach((x) => groups.push(range(x)!));
    else groups.push(range(part) ?? part.split(/[,\s]+/).filter(Boolean));
  }
  return groups.filter((g) => g.length >= 2);
}

/** [["1","2"],["5","6","7"]] → "1-2, 5-7" (연속이면 범위로) */
export function fmtBridges(groups?: string[][]): string {
  return (groups ?? [])
    .map((g) => {
      const nums = g.map(Number);
      const sorted = [...nums].sort((a, b) => a - b);
      const contiguous = nums.every((x) => Number.isInteger(x)) && sorted.every((x, i) => i === 0 || x === sorted[i - 1] + 1);
      return contiguous && sorted.length > 1 ? `${sorted[0]}-${sorted.at(-1)}` : g.join(',');
    })
    .join('; ');
}

/** 단자대 안에서 이어지는 (포트, 단자) */
export function insideTerminal(n: DeviceNode, port: string, pin: string): { port: string; pin: string }[] {
  const t = n.data.terminal;
  if (!t) return [];
  const group = (t.bridges ?? []).find((g) => g.includes(pin)) ?? [pin];
  const out: { port: string; pin: string }[] = [];
  for (const p of group) for (const side of [TB_A, TB_B]) if (!(side === port && p === pin)) out.push({ port: side, pin: p });
  return out;
}

export interface TerminalRow {
  nodeId: string;
  strip: string;
  terminal: string;
  name: string;
  note: string;
  /** 점퍼 묶음 표시 (예: "1-2") */
  bridge: string;
  /** 외부측·내부측에 물린 선들: 케이블 번호, 선 번호, 색, 반대쪽 장비-포트-핀 */
  a: string[];
  b: string[];
}

/** 단자도: 단자대별·단자별 연결 */
export function terminalRows(nodes: DeviceNode[], edges: CableEdge[]): TerminalRow[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const portName = (nid: string, pid?: string | null) => byId.get(nid)?.data.ports.find((p) => p.id === pid)?.name ?? '';
  const rows: TerminalRow[] = [];
  for (const n of nodes) {
    const t = n.data.terminal;
    if (!t) continue;
    const names = new Map((n.data.ports.find((p) => p.id === TB_A)?.pins ?? []).map((p) => [p.pin, p]));
    for (let i = 1; i <= t.count; i++) {
      const term = String(i);
      const lands = (side: string) =>
        edges
          .filter((e) => (e.source === n.id && e.sourceHandle === side) || (e.target === n.id && e.targetHandle === side))
          .flatMap((e) => {
            const here = e.source === n.id && e.sourceHandle === side ? 'a' : 'b';
            const otherNode = here === 'a' ? e.target : e.source;
            const otherPort = here === 'a' ? e.targetHandle : e.sourceHandle;
            const other = `${byId.get(otherNode)?.data.name ?? ''} ${portName(otherNode, otherPort)}`;
            const wires = (e.data?.wires ?? []).filter((w) => (here === 'a' ? w.a : w.b) === term);
            return wires.map((w) => {
              const otherPin = here === 'a' ? w.b : w.a;
              return [e.data?.cableNo, w.mark && tr('선 {0}', { 0: w.mark }), w.color, `→ ${other}-${otherPin}`].filter(Boolean).join(' ');
            });
          });
      const g = (t.bridges ?? []).find((x) => x.includes(term));
      rows.push({
        nodeId: n.id, strip: t.prefix, terminal: term, name: names.get(term)?.name ?? '', note: names.get(term)?.note ?? '',
        bridge: g ? fmtBridges([g]) : '', a: lands(TB_A), b: lands(TB_B),
      });
    }
  }
  return rows;
}

/** 단자대 점검: 같은 단자에 3가닥 이상, 점퍼 단자 번호 범위 밖, 이름 없는데 선이 물림 */
export function terminalIssues(rows: TerminalRow[], nodes: DeviceNode[]) {
  const issues: { level: 'warn' | 'info'; kind: string; msg: string; nodeId: string }[] = [];
  for (const r of rows) {
    if (r.a.length > 2 || r.b.length > 2) issues.push({ level: 'warn', kind: '단자대', msg: tr('{0}:{1} 한쪽에 선 {2}가닥 (보통 2가닥까지)', { 0: r.strip, 1: r.terminal, 2: Math.max(r.a.length, r.b.length) }), nodeId: r.nodeId });
  }
  for (const n of nodes) {
    const t = n.data.terminal;
    if (!t) continue;
    for (const g of t.bridges ?? []) {
      const bad = g.filter((x) => !(Number(x) >= 1 && Number(x) <= t.count));
      if (bad.length) issues.push({ level: 'warn', kind: '단자대', msg: tr('{0}: 점퍼 단자 {1}번이 단자 수({2}) 밖', { 0: t.prefix, 1: bad.join(','), 2: t.count }), nodeId: n.id });
    }
  }
  return issues;
}
