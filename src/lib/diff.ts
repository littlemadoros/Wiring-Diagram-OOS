/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 두 도면 비교: 버전 기록에서 "무엇이 바뀌었나"를 보여 주고, 저장할 때 자동 메모를 만든다.
 */
import type { CableEdge, DeviceNode, DiagramDoc } from '../types';
import { tr } from '../i18n';

export interface ItemChange {
  id: string;
  label: string;
  fields: string[];
}

export interface DocDiff {
  devices: { added: ItemChange[]; removed: ItemChange[]; changed: ItemChange[] };
  cables: { added: ItemChange[]; removed: ItemChange[]; changed: ItemChange[] };
  pages: { added: string[]; removed: string[]; renamed: string[] };
  zones: number;
  /** 주석 추가·삭제·수정 수 */
  notes: number;
  racks: number;
  /** 3D 설치도 변경 */
  scenes: number;
  doc: string[];
  empty: boolean;
}

const DEVICE_FIELDS: Record<string, string> = {
  name: tr('이름'), model: tr('모델'), location: tr('위치'), category: '분류', ports: tr('포트'), assetNo: tr('자산번호'), serial: tr('시리얼'), ip: 'IP',
  powerW: tr('소비전력'), partNo: tr('부품번호'), firmware: tr('펌웨어'), pageId: tr('페이지'), passthrough: tr('패치'), panel: tr('실물 사진'), panelView: tr('사진 표시'),
  rackId: tr('랙'), rackU: tr('랙 위치'), heightU: tr('높이'), ground: tr('접지'), harness: tr('하네스'), harnessWires: tr('하네스 결선'), terminal: tr('단자대'), spec: tr('규격'), faces: tr('3D 사진'),
};
const CABLE_FIELDS: Record<string, string> = {
  cableNo: tr('번호'), signal: '신호', cableType: tr('종류'), connectorA: tr('출발 커넥터'), connectorB: tr('도착 커넥터'), lengthM: tr('길이'), note: tr('비고'),
  verify: tr('현장 확인'), gauge: tr('전선 굵기'), wires: tr('결선표'),
};
const META_FIELDS: Record<string, string> = { drawingNo: tr('도면번호'), revision: tr('리비전'), site: tr('현장'), author: tr('작성자'), paper: tr('용지'), revisions: tr('리비전 기록') };

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

function fieldsChanged(a: Record<string, unknown>, b: Record<string, unknown>, names: Record<string, string>) {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  const out: string[] = [];
  for (const k of keys) {
    if (k.startsWith('_') || same(a[k], b[k])) continue;
    out.push(names[k] ?? k);
  }
  return out;
}

const deviceLabel = (n: DeviceNode) => n.data.name || n.id;
const cableLabel = (e: CableEdge, nodes: Map<string, DeviceNode>) =>
  `${e.data?.cableNo || e.id} (${nodes.get(e.source)?.data.name ?? '?'} → ${nodes.get(e.target)?.data.name ?? '?'})`;

/** before → after 차이 */
export function diffDocs(before: DiagramDoc, after: DiagramDoc): DocDiff {
  const bn = new Map(before.nodes.map((n) => [n.id, n]));
  const an = new Map(after.nodes.map((n) => [n.id, n]));
  const devices: DocDiff['devices'] = { added: [], removed: [], changed: [] };
  for (const n of after.nodes) {
    const o = bn.get(n.id);
    if (!o) devices.added.push({ id: n.id, label: deviceLabel(n), fields: [] });
    else {
      const f = fieldsChanged(o.data as never, n.data as never, DEVICE_FIELDS);
      if (o.position.x !== n.position.x || o.position.y !== n.position.y) f.push(tr('위치 이동'));
      if (f.length) devices.changed.push({ id: n.id, label: deviceLabel(n), fields: f });
    }
  }
  for (const n of before.nodes) if (!an.has(n.id)) devices.removed.push({ id: n.id, label: deviceLabel(n), fields: [] });

  const be = new Map(before.edges.map((e) => [e.id, e]));
  const ae = new Map(after.edges.map((e) => [e.id, e]));
  const cables: DocDiff['cables'] = { added: [], removed: [], changed: [] };
  for (const e of after.edges) {
    const o = be.get(e.id);
    if (!o) cables.added.push({ id: e.id, label: cableLabel(e, an), fields: [] });
    else {
      const f = fieldsChanged((o.data ?? {}) as never, (e.data ?? {}) as never, CABLE_FIELDS);
      if (o.source !== e.source || o.target !== e.target || o.sourceHandle !== e.sourceHandle || o.targetHandle !== e.targetHandle) f.push(tr('연결 포트'));
      if (f.length) cables.changed.push({ id: e.id, label: cableLabel(e, an), fields: f });
    }
  }
  for (const e of before.edges) if (!ae.has(e.id)) cables.removed.push({ id: e.id, label: cableLabel(e, bn), fields: [] });

  const bp = new Map(before.pages.map((p) => [p.id, p.name]));
  const ap = new Map(after.pages.map((p) => [p.id, p.name]));
  const pages = {
    added: after.pages.filter((p) => !bp.has(p.id)).map((p) => p.name),
    removed: before.pages.filter((p) => !ap.has(p.id)).map((p) => p.name),
    renamed: after.pages.filter((p) => bp.has(p.id) && bp.get(p.id) !== p.name).map((p) => `${bp.get(p.id)} → ${p.name}`),
  };
  const doc: string[] = [];
  if (before.title !== after.title) doc.push(tr('제목: {0} → {1}', { 0: before.title, 1: after.title }));
  for (const [k, label] of Object.entries(META_FIELDS)) {
    const a = (before.meta as unknown as Record<string, unknown>)[k];
    const b = (after.meta as unknown as Record<string, unknown>)[k];
    if (!same(a, b)) doc.push(`${label}: ${a || tr('없음')} → ${b || tr('없음')}`);
  }
  const zones = same(before.zones, after.zones) ? 0 : Math.max(1, Math.abs(before.zones.length - after.zones.length));
  const racks = same(before.racks, after.racks) ? 0 : 1;
  const scenes = same(before.scenes ?? [], after.scenes ?? []) ? 0 : 1;
  const bNote = new Map((before.notes ?? []).map((n) => [n.id, n]));
  const aNote = new Map((after.notes ?? []).map((n) => [n.id, n]));
  let notes = 0;
  for (const [id, n] of aNote) if (!bNote.has(id) || !same(bNote.get(id), n)) notes += 1;
  for (const id of bNote.keys()) if (!aNote.has(id)) notes += 1;
  const empty =
    !devices.added.length && !devices.removed.length && !devices.changed.length &&
    !cables.added.length && !cables.removed.length && !cables.changed.length &&
    !pages.added.length && !pages.removed.length && !pages.renamed.length && !doc.length && !zones && !racks && !notes && !scenes;
  return { devices, cables, pages, zones, notes, racks, scenes, doc, empty };
}

/** 한 줄 요약 (자동 버전 메모) */
export function diffSummary(d: DocDiff): string {
  if (d.empty) return tr('변경 없음');
  const part = (name: string, x: { added: unknown[]; removed: unknown[]; changed: unknown[] }) => {
    const s = [x.added.length && `+${x.added.length}`, x.removed.length && `−${x.removed.length}`, x.changed.length && tr('수정 {0}', { 0: x.changed.length })].filter(Boolean);
    return s.length ? `${name} ${s.join(' ')}` : '';
  };
  const moved = d.devices.changed.length && d.devices.changed.every((c) => c.fields.length === 1 && c.fields[0] === '위치 이동');
  return [
    moved ? tr('장비 위치 이동 {0}', { 0: d.devices.changed.length }) : part(tr('장비'), d.devices),
    part(tr('케이블'), d.cables),
    d.pages.added.length || d.pages.removed.length || d.pages.renamed.length ? tr('페이지 변경') : '',
    d.zones ? tr('구역 변경') : '',
    d.notes ? tr('주석 {0}', { 0: d.notes }) : '',
    d.racks ? tr('랙 변경') : '',
    d.scenes ? tr('3D 설치도 변경') : '',
    ...d.doc.slice(0, 2),
  ]
    .filter(Boolean)
    .join(' · ');
}
