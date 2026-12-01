/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 배선도 화면에 그릴 노드·케이블 만들기 (상태 → React Flow 표시용).
 * 모두 순수 함수: 편집 화면(App)이 useMemo로 부름
 */
import type { Edge } from '@xyflow/react';
import type { Rack } from '../types';
import type { CableEdge, DeviceNode as DeviceNodeT, Note, Page, PageBackground, Zone, DeviceSpec } from '../types';
import type { OffPageNodeT } from '../nodes/OffPageNode';
import type { ZoneNodeT } from '../nodes/ZoneNode';
import type { NoteNodeT } from '../notes/NoteNode';
import type { BgNodeT } from '../background/BgNode';
import { defaultLayer } from '../notes/NoteForm';
import { rackLabel } from '../lib/racks';
import { specStatus } from '../lib/specs';
import { cableMismatch, formatLength } from '../lib/graph';
import { SIGNAL_DEFS, signalDef } from '../signals';
import { BG, NOTE, OFF, ZONE } from './util';
import { tr } from '../i18n';

export type Size = { width: number; height: number };
type HandleBounds = { source?: { id?: string | null; y: number; height: number }[] | null; target?: { id?: string | null; y: number; height: number }[] | null } | undefined;

/** 현재 페이지 장비와 다른 페이지 장비를 잇는 케이블 → 연결 기호(가짜 노드)와 케이블 끝 바꾸기 */
export function buildOffPage(
  edges: CableEdge[],
  nodes: DeviceNodeT[],
  pageNodeIds: Set<string>,
  pages: Page[],
  handleBoundsOf: (nodeId: string) => HandleBounds,
  stubSizes: Record<string, Size>,
) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const stubs: OffPageNodeT[] = [];
  const remap = new Map<string, Partial<CableEdge>>();
  const handleY = (nodeId: string, handleId: string | null | undefined, type: 'source' | 'target') => {
    const bounds = handleBoundsOf(nodeId);
    const hb = bounds?.[type]?.find((h) => h.id === handleId) ?? [...(bounds?.source ?? []), ...(bounds?.target ?? [])].find((h) => h.id === handleId);
    return hb ? hb.y + hb.height / 2 : 30;
  };
  for (const e of edges) {
    const sIn = pageNodeIds.has(e.source);
    const tIn = pageNodeIds.has(e.target);
    if (sIn === tIn) continue;
    const local = byId.get(sIn ? e.source : e.target);
    const remote = byId.get(sIn ? e.target : e.source);
    if (!local || !remote) continue;
    const dir = sIn ? 'out' : 'in';
    const w = local.measured?.width ?? 180;
    const y = local.position.y + handleY(local.id, sIn ? e.sourceHandle : e.targetHandle, sIn ? 'source' : 'target') - 24;
    const id = `${OFF}${e.id}`;
    stubs.push({
      id,
      type: 'offpage',
      ...(stubSizes[id] ? { measured: stubSizes[id] } : {}),
      position: { x: dir === 'out' ? local.position.x + w + 70 : local.position.x - 230, y },
      draggable: false,
      selectable: false,
      connectable: false,
      data: {
        dir,
        pageName: pages.find((p) => p.id === remote.data.pageId)?.name ?? '',
        deviceName: remote.data.name,
        portName: remote.data.ports.find((p) => p.id === (sIn ? e.targetHandle : e.sourceHandle))?.name ?? '',
        color: signalDef(e.data!.signal).color,
        targetNodeId: remote.id,
        targetPageId: remote.data.pageId ?? '',
      },
    });
    remap.set(e.id, sIn ? { target: id, targetHandle: 'in' } : { source: id, sourceHandle: 'out' });
  }
  // 기호가 장비 상자와 겹치면 그 장비 아래로 내림
  const boxes = nodes
    .filter((n) => pageNodeIds.has(n.id))
    .map((n) => ({ x: n.position.x, y: n.position.y, w: n.measured?.width ?? 180, h: n.measured?.height ?? 80 }));
  const SW = 160;
  for (const st of stubs) {
    const h = stubSizes[st.id]?.height ?? 52;
    for (let guard = 0; guard < 20; guard++) {
      const hit = boxes.find((b) => st.position.x < b.x + b.w && st.position.x + SW > b.x && st.position.y < b.y + b.h && st.position.y + h > b.y);
      if (!hit) break;
      st.position = { ...st.position, y: hit.y + hit.h + 10 };
    }
  }
  // 같은 장비·같은 쪽의 기호는 겹치지 않게 아래로 밀어 쌓기
  const groups = new Map<string, OffPageNodeT[]>();
  for (const st of stubs) {
    const key = `${st.position.x}|${st.data.dir}`;
    groups.set(key, [...(groups.get(key) ?? []), st]);
  }
  for (const list of groups.values()) {
    list.sort((a, b) => a.position.y - b.position.y);
    for (let i = 1; i < list.length; i++) {
      const minY = list[i - 1].position.y + (stubSizes[list[i - 1].id]?.height ?? 52) + 8;
      if (list[i].position.y < minY) list[i].position = { ...list[i].position, y: minY };
    }
  }
  return { stubs, remap };
}
export type OffPage = ReturnType<typeof buildOffPage>;

/** 구역 상자 */
export function zoneViewNodes(zones: Zone[], pageId: string, selId: string | null): ZoneNodeT[] {
  return zones
    .filter((z) => z.pageId === pageId)
    .map((z) => ({
      id: `${ZONE}${z.id}`,
      type: 'zone',
      position: { x: z.x, y: z.y },
      width: z.w,
      height: z.h,
      zIndex: -1,
      selected: selId === z.id,
      data: { label: z.label, color: z.color },
    }));
}

/** 주석: 뒤(장비 아래) / 앞(장비 위) 두 겹 */
export function noteViewNodes(notes: Note[], pageId: string, selId: string | null) {
  const back: NoteNodeT[] = [];
  const front: NoteNodeT[] = [];
  for (const n of notes) {
    if (n.pageId !== pageId) continue;
    const layer = n.layer ?? defaultLayer(n.kind);
    const node: NoteNodeT = {
      id: `${NOTE}${n.id}`,
      type: 'note',
      position: { x: n.x, y: n.y },
      width: n.w,
      height: n.h,
      zIndex: layer === 'back' ? -1 : 5,
      selected: selId === n.id,
      connectable: false,
      data: n as NoteNodeT['data'],
    };
    (layer === 'back' ? back : front).push(node);
  }
  return { back, front };
}

/** 페이지 배경 이미지: 맨 아래 (구역보다 아래) */
export function bgViewNodes(bg: PageBackground | undefined, pageId: string, selected: boolean): BgNodeT[] {
  if (!bg) return [];
  return [
    {
      id: `${BG}${pageId}`,
      type: 'bgimage',
      position: { x: bg.x, y: bg.y },
      width: bg.w,
      height: bg.h,
      // 선택하면 React Flow가 +1000 하므로, 선택 중에도 장비 아래에 있게
      zIndex: selected && !bg.locked ? -1010 : -10,
      draggable: !bg.locked,
      selectable: !bg.locked,
      focusable: !bg.locked,
      connectable: false,
      deletable: !bg.locked,
      selected: selected && !bg.locked,
      className: bg.locked ? 'is-locked' : '',
      data: bg as BgNodeT['data'],
    },
  ];
}

/** 장비별 쓰는 포트 (간단 보기에서 쓰는 포트만 보이기) */
export function usedPortsOf(edges: CableEdge[]) {
  const m = new Map<string, string[]>();
  const add = (n: string, h?: string | null) => h && m.set(n, [...(m.get(n) ?? []), h]);
  for (const e of edges) {
    add(e.source, e.sourceHandle);
    add(e.target, e.targetHandle);
  }
  return m;
}

export interface Trace { nodeIds: Set<string>; edgeIds: Set<string> }
interface Elec { badNodes: Set<string>; badEdges: Set<string> }

/** 이 페이지 장비: 랙 표시·규격 갱신·신호 경로 강조·전기 점검 표시를 붙임 */
export function deviceViewNodes(nodes: DeviceNodeT[], pageNodeIds: Set<string>, racks: Rack[], trace: Trace | null, elec: Elec, specLatest: Map<string, DeviceSpec>, usedPorts: Map<string, string[]>) {
  return nodes
    .filter((n) => pageNodeIds.has(n.id))
    .map((n) => {
      const r = rackLabel(n, racks);
      const old = specStatus(n, specLatest) === 'outdated';
      const used = n.data.view === 'compact' ? usedPorts.get(n.id) ?? [] : null;
      const v = r || old || used ? { ...n, data: { ...n.data, ...(r ? { _rack: r } : {}), ...(old ? { _specOld: true } : {}), ...(used ? { _used: used } : {}) } } : n;
      const cls = [trace ? (trace.nodeIds.has(n.id) ? 'lit' : 'dim') : '', elec.badNodes.has(n.id) ? 'has-issue' : ''].filter(Boolean).join(' ');
      return cls ? { ...v, className: cls } : v;
    });
}

/** 연결 기호에도 신호 경로 강조 */
export function stubViewNodes(offPage: OffPage, trace: Trace | null) {
  return offPage.stubs.map((st) => (trace ? { ...st, className: trace.nodeIds.has(st.data.targetNodeId) ? 'lit' : 'dim' } : st));
}

/** 이 페이지 케이블 (다른 페이지로 가는 케이블은 연결 기호로) */
export function cableViewEdges(edges: CableEdge[], nodes: DeviceNodeT[], pageNodeIds: Set<string>, offPage: OffPage, trace: Trace | null, surfaceColor: string, elec: Elec): Edge[] {
  return edges.flatMap((e) => {
    const both = pageNodeIds.has(e.source) && pageNodeIds.has(e.target);
    const remap = offPage.remap.get(e.id);
    if (!both && !remap) return [];
    const d = e.data!;
    const def = signalDef(d.signal);
    const lit = trace?.edgeIds.has(e.id);
    const mismatch = cableMismatch(e, nodes);
    const verify = !!d.verify;
    const bad = elec.badEdges.has(e.id);
    return [{
      ...e,
      ...remap,
      type: 'smoothstep',
      className: trace && !lit ? 'dim' : '',
      animated: !!lit,
      zIndex: lit || e.selected ? 10 : 0,
      label: `${bad ? '⚡ ' : mismatch ? '⚠ ' : verify ? '? ' : ''}${d.cableNo}${d.lengthM != null ? ` · ${d.lengthEst ? '≈' : ''}${formatLength(d.lengthM)}` : ''}${bad ? tr(' · 전기 점검') : mismatch ? tr(' · 변환기 필요') : verify ? tr(' · 확인 필요') : ''}`,
      labelStyle: { fill: bad ? '#dc2626' : mismatch || verify ? '#b45309' : def.color, fontWeight: 600, fontSize: 10 },
      // CSS 변수는 PNG/PDF 캡처에서 검게 나와서 실제 색으로 지정
      labelBgStyle: { fill: surfaceColor },
      labelBgPadding: [4, 2] as [number, number],
      labelBgBorderRadius: 3,
      style: {
        stroke: def.color,
        strokeWidth: e.selected ? 3.5 : lit ? 3 : 2,
        strokeDasharray: mismatch ? '2 3' : verify ? '1 5' : def.dashed ? '6 4' : undefined,
        strokeLinecap: verify ? ('round' as const) : undefined,
      },
    }];
  });
}

/** 범례: 도면에 쓰인 신호만 */
export function usedSignalsOf(nodes: DeviceNodeT[], edges: CableEdge[]) {
  const used = new Set<string>();
  edges.forEach((e) => used.add(e.data!.signal));
  nodes.forEach((n) => n.data.ports.forEach((p) => used.add(p.signal)));
  return [...SIGNAL_DEFS.filter((s) => used.has(s.id)), ...[...used].filter((id) => !SIGNAL_DEFS.some((s) => s.id === id)).map(signalDef)];
}
