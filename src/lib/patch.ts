/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 패치 패널(통과형 장비) 처리
 * - 같은 번호의 입력/출력 포트가 짝: 후면 3(입력) ↔ 전면 3(출력)
 * - 신호 경로 추적은 패치 패널에서 짝 포트로만 이어짐
 * - 패치 경로: 출발 장비 → 패널(들) → 도착 장비로 이어지는 케이블 묶음
 */
import type { CableEdge, DeviceNode } from '../types';
import { formatCableNo } from './graph';
import { tr } from '../i18n';

/** 통과형 장비에서 port의 짝 포트 id */
export function pairedPort(node: DeviceNode | undefined, portId?: string | null): string | null {
  if (!node?.data.passthrough || !portId) return null;
  const p = node.data.ports.find((x) => x.id === portId);
  if (!p) return null;
  const same = node.data.ports.filter((x) => x.dir === p.dir);
  const other = node.data.ports.filter((x) => x.dir !== p.dir);
  return other.at(same.indexOf(p))?.id ?? null;
}

/**
 * 선택한 장비 기준 신호 경로 (상류·하류).
 * 일반 장비는 들어온 신호가 모든 출력으로 나간다고 보고,
 * 패치 패널은 들어온 포트의 짝 포트로만 이어간다.
 */
export function traceSignalPath(nodeId: string, edges: CableEdge[], nodes: DeviceNode[]) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const nodeIds = new Set<string>([nodeId]);
  const edgeIds = new Set<string>();
  const dirOf = (nid: string, h?: string | null) => byId.get(nid)?.data.ports.find((p) => p.id === h)?.dir;
  // 케이블 방향: 출력→입력. 한쪽만 양방향(io)이면 입력/출력 쪽을 따라 방향을 정함 (예: PC USB(io) → DisplayLink USB IN)
  // 양쪽 모두 양방향이면 방향이 없으므로 선택한 장비에서 한 단계만 표시
  const orient = (e: CableEdge): [string, string | null | undefined, string, string | null | undefined] | null => {
    const sd = dirOf(e.source, e.sourceHandle);
    const td = dirOf(e.target, e.targetHandle);
    if (sd === 'io' && td === 'io') return null;
    if (td === 'in' || sd === 'out') return [e.source, e.sourceHandle, e.target, e.targetHandle];
    if (sd === 'in' || td === 'out') return [e.target, e.targetHandle, e.source, e.sourceHandle];
    return null;
  };
  const directed = edges.map((e) => ({ e, o: orient(e) }));
  for (const { e, o } of directed) {
    if (o || (e.source !== nodeId && e.target !== nodeId)) continue;
    edgeIds.add(e.id);
    nodeIds.add(e.source === nodeId ? e.target : e.source);
  }

  const walk = (dir: 'down' | 'up') => {
    // 스택: [장비, 이어갈 포트(null = 전부)]
    const stack: [string, string | null][] = [[nodeId, null]];
    const seen = new Set<string>();
    while (stack.length) {
      const [cur, port] = stack.pop()!;
      const key = `${cur}|${port ?? '*'}`;
      if (seen.has(key)) continue;
      seen.add(key);
      for (const { e, o } of directed) {
        if (!o) continue;
        const [src, srcPort, dst, dstPort] = o;
        const from = dir === 'down' ? src : dst;
        const fromPort = dir === 'down' ? srcPort : dstPort;
        if (from !== cur || (port && fromPort !== port)) continue;
        const to = dir === 'down' ? dst : src;
        const toPort = dir === 'down' ? dstPort : srcPort;
        edgeIds.add(e.id);
        nodeIds.add(to);
        const next = byId.get(to);
        stack.push([to, next?.data.passthrough ? pairedPort(next, toPort) ?? '__none__' : null]);
      }
    }
  };
  walk('down');
  walk('up');
  return { nodeIds, edgeIds };
}

/** 패치 패널을 하나 이상 거치는 케이블 묶음 (출발 → 패널 → … → 도착) */
export function patchChains(nodes: DeviceNode[], edges: CableEdge[]): CableEdge[][] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const isPatch = (id: string) => !!byId.get(id)?.data.passthrough;
  const outOf = (nodeId: string, port: string | null) => edges.find((e) => e.source === nodeId && e.sourceHandle === port);
  const into = (nodeId: string, port: string | null) => edges.find((e) => e.target === nodeId && e.targetHandle === port);

  const chains: CableEdge[][] = [];
  for (const start of edges) {
    if (!isPatch(start.target)) continue;
    // 시작 케이블: 출발이 일반 장비이거나, 출발 패널의 짝 포트에 들어오는 케이블이 없는 경우
    if (isPatch(start.source) && into(start.source, pairedPort(byId.get(start.source), start.sourceHandle))) continue;
    const chain = [start];
    let cur = start;
    const guard = new Set([start.id]);
    while (isPatch(cur.target)) {
      const next = outOf(cur.target, pairedPort(byId.get(cur.target), cur.targetHandle));
      if (!next || guard.has(next.id)) break;
      chain.push(next);
      guard.add(next.id);
      cur = next;
    }
    if (chain.length >= 2) chains.push(chain);
  }
  return chains;
}

/** 패치 경로의 케이블 번호를 C-005-A, C-005-B … 로 정리. 바뀐 케이블 수 반환 */
export function renumberPatchChains(nodes: DeviceNode[], edges: CableEdge[]) {
  const rename = new Map<string, string>();
  for (const chain of patchChains(nodes, edges)) {
    const base = Number(String(chain[0].data?.cableNo ?? '').replace(/-[A-Z]$/, '').replace(/\D/g, ''));
    if (!Number.isFinite(base) || base <= 0) continue;
    chain.forEach((e, i) => rename.set(e.id, `${formatCableNo(base)}-${String.fromCharCode(65 + i)}`));
  }
  let changed = 0;
  const next = edges.map((e) => {
    const no = rename.get(e.id);
    if (!no || no === e.data?.cableNo) return e;
    changed += 1;
    return { ...e, data: { ...e.data!, cableNo: no } };
  });
  return { edges: next, changed };
}

export interface PatchRow {
  id: string;
  cables: string;
  from: string;
  via: string;
  to: string;
  lengthM: number | null;
  signal: string;
  open: boolean;
}

/** 패치 경로 보고서 */
export function patchRows(nodes: DeviceNode[], edges: CableEdge[]): PatchRow[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const port = (nodeId: string, h?: string | null) => byId.get(nodeId)?.data.ports.find((p) => p.id === h)?.name ?? '';
  const name = (id: string) => byId.get(id)?.data.name ?? id;
  return patchChains(nodes, edges).map((chain) => {
    const first = chain[0];
    const last = chain.at(-1)!;
    const lengths = chain.map((e) => e.data?.lengthM);
    return {
      id: first.id,
      cables: chain.map((e) => e.data?.cableNo).join(' → '),
      from: `${name(first.source)} · ${port(first.source, first.sourceHandle)}`,
      via: chain
        .slice(1)
        .map((e) => tr('{0} {1}번', { 0: name(e.source), 1: port(e.source, e.sourceHandle).replace(/\D/g, '') }))
        .join(' → '),
      to: `${name(last.target)} · ${port(last.target, last.targetHandle)}`,
      lengthM: lengths.every((l) => l != null) ? lengths.reduce<number>((s, l) => s + (l ?? 0), 0) : null,
      signal: first.data?.signal ?? '',
      open: !!byId.get(last.target)?.data.passthrough,
    };
  });
}
