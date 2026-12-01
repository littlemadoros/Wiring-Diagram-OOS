/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 케이블 연결 규칙 (순수 함수)
 * - 방향: 출력(또는 양방향) → 입력(또는 양방향)
 * - 신호: 같은 신호끼리 ("다른 신호 연결 허용"이면 달라도 됨, 단자대는 무엇이든)
 * - 입력·양방향 포트는 케이블 1개 (단자대는 여러 개)
 */
import type { Connection } from '@xyflow/react';
import { nextCableNo } from '../lib/graph';
import { mateConnector, signalDef, TERM } from '../signals';
import type { CableEdge, DeviceNode as DeviceNodeT, Port } from '../types';

export const portOf = (nodes: DeviceNodeT[], nodeId: string, handle?: string | null) => nodes.find((n) => n.id === nodeId)?.data.ports.find((p) => p.id === handle);

export interface End { node: string; handle: string | null | undefined; port: Port }

/** 연결 방향 정리: 출력(또는 양방향) → 입력(또는 양방향). 맞지 않으면 null */
export function normalizeConnection(nodes: DeviceNodeT[], c: Connection): { src: End; dst: End } | null {
  if (!c.source || !c.target || c.source === c.target) return null;
  const s = portOf(nodes, c.source, c.sourceHandle);
  const t = portOf(nodes, c.target, c.targetHandle);
  if (!s || !t) return null;
  const flip = s.dir === 'in' || t.dir === 'out';
  const src = flip ? { node: c.target, handle: c.targetHandle, port: t } : { node: c.source, handle: c.sourceHandle, port: s };
  const dst = flip ? { node: c.source, handle: c.sourceHandle, port: s } : { node: c.target, handle: c.targetHandle, port: t };
  if (src.port.dir === 'in' || dst.port.dir === 'out') return null; // 입력-입력, 출력-출력
  return { src, dst };
}

/** 포트에 이미 케이블이 꽂혀 있는지 */
export const portUsed = (edges: CableEdge[], nodeId: string, handle?: string | null) =>
  edges.some((e) => (e.source === nodeId && e.sourceHandle === handle) || (e.target === nodeId && e.targetHandle === handle));

export function canConnect(nodes: DeviceNodeT[], edges: CableEdge[], c: Connection, allowMismatch: boolean): boolean {
  const n = normalizeConnection(nodes, c);
  if (!n) return false;
  const term = n.src.port.signal === TERM || n.dst.port.signal === TERM;
  if (n.src.port.signal !== n.dst.port.signal && !allowMismatch && !term) return false;
  // 단자대 포트에는 케이블 여러 개 (다심 케이블·여러 장비)
  if (n.dst.port.signal !== TERM && portUsed(edges, n.dst.node, n.dst.handle)) return false;
  if (n.src.port.dir === 'io' && n.src.port.signal !== TERM && portUsed(edges, n.src.node, n.src.handle)) return false;
  return true;
}

/** 새 케이블 (번호는 다음 번호, 커넥터는 포트에 맞는 짝) */
export function newCable(n: { src: End; dst: End }, existing: CableEdge[], id: string, cableFloor = 0): CableEdge {
  // 단자대와 이으면 케이블 신호는 반대쪽 장비 포트 신호
  const signal = n.src.port.signal === TERM ? n.dst.port.signal : n.src.port.signal;
  const def = signalDef(signal);
  return {
    source: n.src.node,
    sourceHandle: n.src.handle ?? null,
    target: n.dst.node,
    targetHandle: n.dst.handle ?? null,
    id,
    data: { cableNo: nextCableNo(existing, cableFloor), signal, cableType: def.cableTypes[0] ?? '', connectorA: mateConnector(n.src.port.connector, def.connector), connectorB: mateConnector(n.dst.port.connector, def.connector), lengthM: null, note: '' },
  };
}

/**
 * 장비 포트를 고친 뒤 케이블 정리: 지운 포트의 케이블은 빼고, 신호가 바뀌면 케이블 신호도 출발 포트를 따름.
 * "다른 신호 연결 허용"이 꺼져 있으면 신호가 어긋난 케이블도 뺌
 */
export function reconcileCables(edges: CableEdge[], nodes: DeviceNodeT[], nodeId: string, nextPorts: Port[], allowMismatch: boolean): CableEdge[] {
  const portSignal = (id: string, handle?: string | null) => (id === nodeId ? nextPorts.find((x) => x.id === handle)?.signal : portOf(nodes, id, handle)?.signal);
  return edges.flatMap((e) => {
    if (e.source !== nodeId && e.target !== nodeId) return [e];
    const sSig = portSignal(e.source, e.sourceHandle);
    const tSig = portSignal(e.target, e.targetHandle);
    if (!sSig || !tSig) return [];
    if (sSig === TERM || tSig === TERM) {
      const sig = sSig === TERM ? tSig : sSig;
      return [sig === e.data!.signal || sig === TERM ? e : { ...e, data: { ...e.data!, signal: sig } }];
    }
    if (sSig !== tSig && !allowMismatch) return [];
    return [sSig === e.data!.signal ? e : { ...e, data: { ...e.data!, signal: sSig } }];
  });
}
