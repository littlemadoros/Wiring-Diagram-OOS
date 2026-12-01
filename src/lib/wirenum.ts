/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 선 번호 자동 부여 (케이블 결선표·하네스 결선의 "선 번호")
 * - cable:     케이블 번호-순번        C-012-1, C-012-2 … / 하네스는 하네스 이름-순번
 * - serial:    일련번호                W001, W002 …
 * - potential: 전위 번호 (EPLAN 방식) 전기적으로 이어진 선끼리 같은 번호.
 *              케이블 결선표 + 하네스 결선 + 단자대(같은 단자·점퍼)를 따라 묶음
 */
import { cableNum } from './graph';
import { insideTerminal } from './terminals';
import type { CableEdge, DeviceNode, HarnessWire, WireDef } from '../types';

export type WireScheme = 'cable' | 'serial' | 'potential';

export interface WireNumOptions {
  scheme: WireScheme;
  prefix: string;
  start: number;
  digits: number;
  /** false면 비어 있는 선 번호만 채움 */
  overwrite: boolean;
}

export const DEFAULT_WIRE_OPTIONS: WireNumOptions = { scheme: 'cable', prefix: 'W', start: 1, digits: 3, overwrite: false };

const pad = (n: number, d: number) => String(n).padStart(Math.max(1, d), '0');

/** 전위 묶음용 Union-Find */
class DSU {
  private p = new Map<string, string>();
  find(x: string): string {
    if (!this.p.has(x)) this.p.set(x, x);
    let r = x;
    while (this.p.get(r) !== r) r = this.p.get(r)!;
    // 경로 압축
    let c = x;
    while (this.p.get(c) !== r) {
      const n = this.p.get(c)!;
      this.p.set(c, r);
      c = n;
    }
    return r;
  }
  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.p.set(rb, ra);
  }
}

const k = (node: string, port: string | null | undefined, pin: string) => `${node}|${port ?? ''}|${pin}`;

/** 케이블 번호 순, 하네스는 그 뒤 (번호가 늘 같은 순서로 매겨지게) */
function order(nodes: DeviceNode[], edges: CableEdge[]) {
  const cables = [...edges].filter((e) => e.data?.wires?.length).sort((a, b) => cableNum(a.data?.cableNo) - cableNum(b.data?.cableNo) || String(a.data?.cableNo).localeCompare(String(b.data?.cableNo), 'ko', { numeric: true }));
  const harnesses = nodes.filter((n) => n.data.harness && n.data.harnessWires?.length).sort((a, b) => a.data.name.localeCompare(b.data.name, 'ko', { numeric: true }));
  return { cables, harnesses };
}

export function assignWireNumbers(nodes: DeviceNode[], edges: CableEdge[], o: WireNumOptions) {
  const { cables, harnesses } = order(nodes, edges);
  let changed = 0;
  const take = (cur: string | undefined, next: string) => {
    if (!o.overwrite && cur) return cur;
    if (cur !== next) changed += 1;
    return next;
  };

  // 전위 묶음
  let groupOf: ((key: string) => string) | null = null;
  if (o.scheme === 'potential') {
    const dsu = new DSU();
    for (const e of cables) for (const w of e.data!.wires!) dsu.union(k(e.source, e.sourceHandle, w.a), k(e.target, e.targetHandle, w.b));
    for (const n of harnesses) for (const w of n.data.harnessWires!) dsu.union(k(n.id, w.ap, w.a), k(n.id, w.bp, w.b));
    for (const n of nodes) {
      if (!n.data.terminal) continue;
      for (let i = 1; i <= n.data.terminal.count; i++) {
        const pin = String(i);
        for (const x of insideTerminal(n, 'tb-a', pin)) dsu.union(k(n.id, 'tb-a', pin), k(n.id, x.port, x.pin));
      }
    }
    const nums = new Map<string, number>();
    let next = o.start;
    groupOf = (key: string) => {
      const root = dsu.find(key);
      if (!nums.has(root)) nums.set(root, next++);
      return `${o.prefix}${pad(nums.get(root)!, o.digits)}`;
    };
  }

  let serial = o.start;
  const nextSerial = () => `${o.prefix}${pad(serial++, o.digits)}`;

  const cableWires = new Map<string, WireDef[]>();
  for (const e of cables) {
    cableWires.set(
      e.id,
      e.data!.wires!.map((w, i) => {
        const mark =
          o.scheme === 'cable' ? `${e.data!.cableNo}-${i + 1}` : o.scheme === 'serial' ? nextSerial() : groupOf!(k(e.source, e.sourceHandle, w.a));
        return { ...w, mark: take(w.mark, mark) };
      }),
    );
  }
  const harnessWires = new Map<string, HarnessWire[]>();
  harnesses.forEach((n, hi) => {
    harnessWires.set(
      n.id,
      n.data.harnessWires!.map((w, i) => {
        const mark = o.scheme === 'cable' ? `H${hi + 1}-${i + 1}` : o.scheme === 'serial' ? nextSerial() : groupOf!(k(n.id, w.ap, w.a));
        return { ...w, mark: take(w.mark, mark) };
      }),
    );
  });

  return {
    edges: edges.map((e) => (cableWires.has(e.id) ? { ...e, data: { ...e.data!, wires: cableWires.get(e.id)! } } : e)),
    nodes: nodes.map((n) => (harnessWires.has(n.id) ? { ...n, data: { ...n.data, harnessWires: harnessWires.get(n.id)! } } : n)),
    changed,
    total: cables.reduce((s, e) => s + e.data!.wires!.length, 0) + harnesses.reduce((s, n) => s + n.data.harnessWires!.length, 0),
  };
}

/** 전선 라벨 인쇄용 목록: 선 번호, 양 끝 표기, 색, 굵기 */
export function wireLabels(nodes: DeviceNode[], edges: CableEdge[]) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const where = (nid: string, pid: string | null | undefined, pin: string) => {
    const n = byId.get(nid);
    const p = n?.data.ports.find((x) => x.id === pid);
    if (n?.data.terminal) return `${n.data.terminal.prefix}:${pin}`;
    return `${n?.data.name ?? ''} ${p?.name ?? ''}-${pin}`;
  };
  const rows: { mark: string; from: string; to: string; color: string; gauge: string; source: string }[] = [];
  for (const e of edges) for (const w of e.data?.wires ?? []) rows.push({ mark: w.mark ?? '', from: where(e.source, e.sourceHandle, w.a), to: where(e.target, e.targetHandle, w.b), color: w.color ?? '', gauge: w.gauge || e.data?.gauge || '', source: e.data?.cableNo ?? '' });
  for (const n of nodes) for (const w of n.data.harnessWires ?? []) rows.push({ mark: w.mark ?? '', from: where(n.id, w.ap, w.a), to: where(n.id, w.bp, w.b), color: w.color ?? '', gauge: w.gauge ?? '', source: n.data.name });
  return rows.sort((a, b) => a.mark.localeCompare(b.mark, 'ko', { numeric: true }));
}
