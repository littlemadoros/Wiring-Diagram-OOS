/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 핀 경로 추적: 한 커넥터 핀이 케이블 결선표와 하네스 내부 결선을 따라 어느 장비의 어느 핀까지 가는지.
 * - 케이블에 결선표가 있으면 그대로, 없으면 양쪽 핀맵의 같은 핀 번호로 1:1 (추정) 연결
 * - 하네스 장비 안에서는 내부 결선(분기 포함)을 따라감
 */
import type { CableEdge, DeviceNode, Port } from '../types';
import type { ElecIssue } from './electrical';
import { insideTerminal, isPassive } from './terminals';
import { tr } from '../i18n';

export interface PinEnd {
  nodeId: string;
  device: string;
  portId: string;
  port: string;
  pin: string;
  pinName: string;
}

export interface PinPath {
  end: PinEnd;
  /** 지나온 케이블·하네스 (예: "C-027 3→5", "하네스 W12") */
  via: string[];
  /** 결선표 없이 핀 번호로 이어 본 구간이 있음 */
  assumed: boolean;
}

interface Ctx {
  byId: Map<string, DeviceNode>;
  byPort: Map<string, CableEdge[]>;
}

const key = (n: string, p?: string | null) => `${n}|${p ?? ''}`;

function context(nodes: DeviceNode[], edges: CableEdge[]): Ctx {
  const byPort = new Map<string, CableEdge[]>();
  for (const e of edges) for (const k of [key(e.source, e.sourceHandle), key(e.target, e.targetHandle)]) byPort.set(k, [...(byPort.get(k) ?? []), e]);
  return { byId: new Map(nodes.map((n) => [n.id, n])), byPort };
}

const portOf = (ctx: Ctx, n: string, p?: string | null): Port | undefined => ctx.byId.get(n)?.data.ports.find((x) => x.id === p);
const pinName = (port: Port | undefined, pin: string) => port?.pins?.find((p) => p.pin === pin)?.name ?? '';

/** 케이블 반대쪽 핀들 */
function acrossCable(ctx: Ctx, e: CableEdge, fromNode: string, fromPort: string, pin: string) {
  const isSource = e.source === fromNode && e.sourceHandle === fromPort;
  const toNode = isSource ? e.target : e.source;
  const toPort = (isSource ? e.targetHandle : e.sourceHandle) ?? '';
  const wires = e.data?.wires ?? [];
  if (wires.length) {
    return wires
      .filter((w) => (isSource ? w.a : w.b) === pin)
      .map((w) => ({ node: toNode, port: toPort, pin: isSource ? w.b : w.a, label: `${e.data?.cableNo ?? ''}${w.mark ? ` ${w.mark}` : ''}`, assumed: false }));
  }
  // 결선표가 없으면 같은 핀 번호로 이어진다고 봄 (반대쪽 핀맵에 그 번호가 있을 때)
  const other = portOf(ctx, toNode, toPort);
  if (other?.pins?.some((p) => p.pin === pin)) return [{ node: toNode, port: toPort, pin, label: `${e.data?.cableNo ?? ''} (1:1)`, assumed: true }];
  // 반대쪽 포트에 핀맵이 없음: 그 포트까지만 표시
  if (!other?.pins?.length) return [{ node: toNode, port: toPort, pin: '?', label: e.data?.cableNo ?? '', assumed: true }];
  return [];
}

/** 하네스·단자대 안에서 이어지는 핀들 (양방향) */
function insideHarness(n: DeviceNode, port: string, pin: string) {
  const out: { port: string; pin: string; label: string }[] = [];
  if (n.data.terminal) return insideTerminal(n, port, pin).map((x) => ({ ...x, label: `${n.data.terminal!.prefix}:${x.pin}` }));
  for (const w of n.data.harnessWires ?? []) {
    const tag = `${n.data.name}${w.mark ? ` ${w.mark}` : ''}`;
    if (w.ap === port && w.a === pin) out.push({ port: w.bp, pin: w.b, label: tag });
    if (w.bp === port && w.b === pin) out.push({ port: w.ap, pin: w.a, label: tag });
  }
  return out;
}

/** 한 핀에서 출발해 닿는 끝 핀들 */
export function tracePin(nodes: DeviceNode[], edges: CableEdge[], nodeId: string, portId: string, pin: string, ctx = context(nodes, edges)): PinPath[] {
  const results: PinPath[] = [];
  const seen = new Set<string>([`${nodeId}|${portId}|${pin}`]);
  type State = { node: string; port: string; pin: string; via: string[]; assumed: boolean; came?: string };
  const stack: State[] = [{ node: nodeId, port: portId, pin, via: [], assumed: false }];
  while (stack.length) {
    const s = stack.pop()!;
    for (const e of ctx.byPort.get(key(s.node, s.port)) ?? []) {
      if (e.id === s.came) continue;
      for (const x of acrossCable(ctx, e, s.node, s.port, s.pin)) {
        const k = `${x.node}|${x.port}|${x.pin}`;
        if (seen.has(k)) continue;
        seen.add(k);
        const dev = ctx.byId.get(x.node);
        if (!dev) continue;
        const via = [...s.via, x.label];
        const assumed = s.assumed || x.assumed;
        if (x.pin === '?') {
          const p = portOf(ctx, x.node, x.port);
          results.push({ end: { nodeId: dev.id, device: dev.data.name, portId: x.port, port: p?.name ?? x.port, pin: '?', pinName: tr('핀맵 없음') }, via, assumed });
          continue;
        }
        if (isPassive(dev)) {
          const inner = insideHarness(dev, x.port, x.pin);
          if (!inner.length) {
            // 하네스 안에서 끊김
            const p = portOf(ctx, x.node, x.port);
            results.push({ end: { nodeId: dev.id, device: dev.data.name, portId: x.port, port: p?.name ?? x.port, pin: x.pin, pinName: `${pinName(p, x.pin)} (${dev.data.terminal ? tr('단자에서 끝남') : tr('하네스 안에서 연결 없음')})` }, via, assumed });
          }
          for (const i of inner) {
            const k2 = `${x.node}|${i.port}|${i.pin}`;
            if (seen.has(k2)) continue;
            seen.add(k2);
            stack.push({ node: x.node, port: i.port, pin: i.pin, via: [...via, i.label], assumed, came: e.id });
          }
        } else {
          const p = portOf(ctx, x.node, x.port);
          results.push({ end: { nodeId: dev.id, device: dev.data.name, portId: x.port, port: p?.name ?? x.port, pin: x.pin, pinName: pinName(p, x.pin) }, via, assumed });
        }
      }
    }
  }
  return results;
}

/** 모든 (하네스가 아닌) 장비의 핀 → 끝점 */
export function pinEndpoints(nodes: DeviceNode[], edges: CableEdge[]) {
  const ctx = context(nodes, edges);
  const out = new Map<string, PinPath[]>();
  for (const n of nodes) {
    if (isPassive(n)) continue;
    for (const p of n.data.ports) for (const pin of p.pins ?? []) {
      const paths = tracePin(nodes, edges, n.id, p.id, pin.pin, ctx);
      if (paths.length) out.set(`${n.id}|${p.id}|${pin.pin}`, paths);
    }
  }
  return out;
}

export const fmtPinPath = (p: PinPath) => `${p.end.device} ${p.end.port}-${p.end.pin}${p.end.pinName ? ` (${p.end.pinName})` : ''}${p.assumed ? ' *' : ''}`;

/** 하네스 점검: 없는 커넥터·핀, 케이블 없는 커넥터, 신호 이름이 다른 연결 */
export function harnessIssues(nodes: DeviceNode[], edges: CableEdge[]): ElecIssue[] {
  const ctx = context(nodes, edges);
  const issues: ElecIssue[] = [];
  for (const n of nodes) {
    if (!n.data.harness) continue;
    const ports = new Map(n.data.ports.map((p) => [p.id, p]));
    const wires = n.data.harnessWires ?? [];
    if (!wires.length) issues.push({ level: 'info', kind: '하네스', msg: tr('{0}: 내부 결선이 없음', { 0: n.data.name }), nodeId: n.id });
    for (const w of wires) {
      for (const [pid, pin] of [[w.ap, w.a], [w.bp, w.b]] as const) {
        const p = ports.get(pid);
        if (!p) issues.push({ level: 'warn', kind: '하네스', msg: tr('{0}: 없는 커넥터 ({1})', { 0: n.data.name, 1: pid }), nodeId: n.id });
        else if (p.pins?.length && !p.pins.some((x) => x.pin === pin)) issues.push({ level: 'warn', kind: '하네스', msg: tr('{0} {1}: 핀맵에 없는 핀 {2}', { 0: n.data.name, 1: p.name, 2: pin }), nodeId: n.id });
      }
      const an = pinName(ports.get(w.ap), w.a);
      const bn = pinName(ports.get(w.bp), w.b);
      if (an && bn && an.replace(/\s/g, '').toUpperCase() !== bn.replace(/\s/g, '').toUpperCase())
        issues.push({ level: 'info', kind: '하네스', msg: tr('{0}: {1}-{2}({3}) → {4}-{5}({6}) 신호 이름이 다름', { 0: n.data.name, 1: ports.get(w.ap)?.name, 2: w.a, 3: an, 4: ports.get(w.bp)?.name, 5: w.b, 6: bn }), nodeId: n.id });
    }
    for (const p of n.data.ports) {
      if (!(ctx.byPort.get(key(n.id, p.id))?.length)) issues.push({ level: 'info', kind: '하네스', msg: tr('{0} {1}: 연결된 케이블 없음', { 0: n.data.name, 1: p.name }), nodeId: n.id });
    }
  }
  return issues;
}
