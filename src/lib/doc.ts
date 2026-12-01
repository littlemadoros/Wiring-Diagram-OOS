/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { cleanProjectRef } from './project';
import { signalDef } from '../signals';
import { DOC_VERSION, emptyMeta, type CableData, type CableEdge, type DeviceNode, type DiagramDoc, type DeviceSpec, type DiagramMeta, type DeviceFaces, type Note, type Page, type Rack, type Scene, type Zone } from '../types';
import { cleanScenes } from './scenes';
import { cleanRevisions } from './revisions';
import { tr } from '../i18n';

/** 파일로 저장되는 내용만 추려서 직렬화 (선택 상태·화면 측정값 제외) */
export function serializeDoc(title: string, meta: DiagramMeta, pages: Page[], racks: Rack[], zones: Zone[], nodes: DeviceNode[], edges: CableEdge[], notes: Note[] = [], specs: DeviceSpec[] = [], scenes: Scene[] = []) {
  const doc: DiagramDoc = {
    version: DOC_VERSION,
    title,
    meta,
    pages,
    racks,
    zones,
    notes,
    specs,
    scenes,
    nodes: nodes.map(({ id, type, position, data }) => ({ id, type, position, data })),
    edges: edges.map(({ id, source, sourceHandle, target, targetHandle, data }) => ({ id, source, sourceHandle, target, targetHandle, data })),
  };
  return JSON.stringify(doc, null, 2);
}

export const serialize = (doc: DiagramDoc) => serializeDoc(doc.title, doc.meta, doc.pages, doc.racks, doc.zones, doc.nodes, doc.edges, doc.notes, doc.specs, doc.scenes);

// ── 가벼운 직렬화: 변경 감지·실행 취소 이력용 ─────────────
// 장비 사진(data URL, 수백 KB)을 매번 문자열로 만들면 끌기·입력이 느려지고
// 이력 100단계가 메모리를 크게 차지하므로, 사진은 짧은 키("img#3")로 바꿔 둔다.
// 사진은 바뀌지 않는 값이라 키 ↔ 사진 표를 프로그램이 켜져 있는 동안 유지한다.
const IMG_PREFIX = 'img#';
const keyOf = new Map<string, string>();
const imageOf = new Map<string, string>();

function internImage(url: string) {
  let k = keyOf.get(url);
  if (!k) {
    k = `${IMG_PREFIX}${keyOf.size + 1}`;
    keyOf.set(url, k);
    imageOf.set(k, url);
  }
  return k;
}

const FACE_KEYS = ['front', 'back', 'left', 'right', 'top'] as const;
const mapFaces = (f: DeviceFaces, fn: (url: string) => string): DeviceFaces => {
  const out: DeviceFaces = { ...f };
  for (const k of FACE_KEYS) if (typeof out[k] === 'string') out[k] = fn(out[k]!);
  return out;
};

const leanNode = ({ id, type, position, data }: DeviceNode) => {
  if (!data.panel && !data.faces) return { id, type, position, data };
  const d = { ...data };
  if (d.panel) d.panel = { ...d.panel, image: internImage(d.panel.image) };
  if (d.faces) d.faces = mapFaces(d.faces, internImage);
  return { id, type, position, data: d };
};

export function serializeLean(title: string, meta: DiagramMeta, pages: Page[], racks: Rack[], zones: Zone[], nodes: DeviceNode[], edges: CableEdge[], notes: Note[] = [], specs: DeviceSpec[] = [], scenes: Scene[] = []) {
  return JSON.stringify({
    version: DOC_VERSION,
    title,
    meta,
    pages: pages.map((p) => (p.bg ? { ...p, bg: { ...p.bg, image: internImage(p.bg.image) } } : p)),
    racks,
    zones,
    notes: notes.map((n) => (n.image ? { ...n, image: internImage(n.image) } : n)),
    specs: specs.map((sp) =>
      sp.data.panel || sp.data.faces
        ? { ...sp, data: { ...sp.data, ...(sp.data.panel ? { panel: { ...sp.data.panel, image: internImage(sp.data.panel.image) } } : {}), ...(sp.data.faces ? { faces: mapFaces(sp.data.faces, internImage) } : {}) } }
        : sp,
    ),
    scenes: scenes.map((sc) => (sc.table.art ? { ...sc, table: { ...sc.table, art: { ...sc.table.art, image: internImage(sc.table.art.image) } } } : sc)),
    nodes: nodes.map(leanNode),
    edges: edges.map(({ id, source, sourceHandle, target, targetHandle, data }) => ({ id, source, sourceHandle, target, targetHandle, data })),
  });
}

export const serializeLeanDoc = (doc: DiagramDoc) => serializeLean(doc.title, doc.meta, doc.pages, doc.racks, doc.zones, doc.nodes, doc.edges, doc.notes, doc.specs, doc.scenes);

/** 페이지 배경 이미지 검사: 그림·좌표가 이상하면 배경만 뺌 */
function cleanPage(p: Page): Page {
  const b = p.bg;
  if (!b) return p;
  const ok = typeof b.image === 'string' && b.image.startsWith('data:image/') && [b.x, b.y, b.w, b.h].every(Number.isFinite) && b.w > 0 && b.h > 0;
  if (!ok) {
    const { bg: _drop, ...rest } = p;
    return rest;
  }
  const { mmPerUnit, paperMm, ...rest } = b;
  const scaleOk = typeof mmPerUnit === 'number' && Number.isFinite(mmPerUnit) && mmPerUnit > 0;
  const paperOk = Array.isArray(paperMm) && paperMm.length === 2 && paperMm.every((v) => typeof v === 'number' && v > 0);
  return {
    ...p,
    bg: { ...rest, opacity: Math.min(1, Math.max(0.1, Number.isFinite(b.opacity) ? b.opacity : 0.6)), locked: !!b.locked, ...(scaleOk ? { mmPerUnit } : {}), ...(paperOk ? { paperMm } : {}) },
  };
}

/** serializeLean 결과 → 도면 (사진 키를 실제 사진으로) */
export function parseLean(json: string): DiagramDoc {
  const d = JSON.parse(json) as DiagramDoc;
  d.scenes ??= [];
  for (const n of d.nodes) {
    const img = n.data.panel?.image;
    if (img?.startsWith(IMG_PREFIX)) n.data.panel!.image = imageOf.get(img) ?? '';
    if (n.data.faces) n.data.faces = mapFaces(n.data.faces, (u) => (u.startsWith(IMG_PREFIX) ? imageOf.get(u) ?? '' : u));
  }
  for (const sc of d.scenes) if (sc.table.art?.image.startsWith(IMG_PREFIX)) sc.table.art.image = imageOf.get(sc.table.art.image) ?? '';
  for (const n of d.notes ?? []) if (n.image?.startsWith(IMG_PREFIX)) n.image = imageOf.get(n.image) ?? '';
  for (const p of d.pages ?? []) if (p.bg?.image.startsWith(IMG_PREFIX)) p.bg.image = imageOf.get(p.bg.image) ?? '';
  for (const sp of d.specs ?? []) {
    const img = sp.data.panel?.image;
    if (img?.startsWith(IMG_PREFIX)) sp.data.panel!.image = imageOf.get(img) ?? '';
    if (sp.data.faces) sp.data.faces = mapFaces(sp.data.faces, (u) => (u.startsWith(IMG_PREFIX) ? imageOf.get(u) ?? '' : u));
  }
  return d;
}

export const FIRST_PAGE: Page = { id: 'p1', name: tr('1페이지') };

/** 파일 내용 → 도면. 예전 형식(v1~v4)은 자동으로 변환 */
export function parseDoc(content: string): DiagramDoc {
  let raw;
  try {
    raw = JSON.parse(content.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error(tr('배선도 파일 형식이 아닙니다 (JSON으로 읽을 수 없음). 파일이 손상되었거나 다른 종류의 파일입니다.'));
  }
  if (!raw || !Array.isArray(raw.nodes) || !Array.isArray(raw.edges)) throw new Error(tr('배선도 파일 형식이 아닙니다.'));
  if (raw.version === 1) raw = migrateV1(raw);
  if (raw.version === 2) raw = { ...raw, version: 3, racks: [] };
  if (raw.version === 3) raw = { ...raw, version: 4, pages: [FIRST_PAGE] };
  if (raw.version === 4) raw = { ...raw, version: 5, zones: [] };
  if (raw.version === 5) raw = { ...raw, version: 6, notes: [] };
  if (raw.version === 6) raw = { ...raw, version: 7, specs: [] };
  if (raw.version === 7) raw = { ...raw, version: 8, scenes: [] };
  if (raw.version !== DOC_VERSION) throw new Error(tr('지원하지 않는 파일 버전입니다 (v{0}). 프로그램을 최신 버전으로 업데이트하세요.', { 0: raw.version }));
  const pages: Page[] = (Array.isArray(raw.pages) ? raw.pages : []).filter((p: Page) => p && typeof p.id === 'string').map(cleanPage);
  if (!pages.length) pages.push(FIRST_PAGE);
  const pageIds = new Set(pages.map((p) => p.id));
  const nodes = sanitizeNodes(raw.nodes, pages[0].id, pageIds);
  const edges = sanitizeEdges(raw.edges, nodes);
  const zones: Zone[] = (Array.isArray(raw.zones) ? raw.zones : []).filter((z: Zone) => z && pageIds.has(z.pageId));
  const notes: Note[] = (Array.isArray(raw.notes) ? raw.notes : []).filter(
    (n: Note) => n && typeof n.id === 'string' && pageIds.has(n.pageId) && [n.x, n.y, n.w, n.h].every((v) => Number.isFinite(v)),
  );
  const specs: DeviceSpec[] = (Array.isArray(raw.specs) ? raw.specs : []).filter(
    (sp: DeviceSpec) => sp && typeof sp.id === 'string' && Number.isFinite(sp.ver) && sp.data && typeof sp.data === 'object',
  );
  // 없는 규격을 가리키는 연결은 그대로 둠 (라이브러리에 있을 수 있음). 덮어쓰기 목록만 정리
  for (const n of nodes) {
    const l = n.data.spec;
    if (l && (typeof l.id !== 'string' || !Number.isFinite(l.ver))) delete n.data.spec;
  }
  return {
    version: DOC_VERSION,
    title: typeof raw.title === 'string' ? raw.title : tr('제목 없음'),
    meta: (() => {
      const m = { ...emptyMeta(), ...raw.meta } as DiagramMeta;
      const pr = cleanProjectRef(m.project);
      if (pr) m.project = pr;
      else delete m.project;
      const revs = cleanRevisions(m.revisions);
      if (revs) m.revisions = revs;
      else delete m.revisions;
      return m;
    })(),
    pages,
    racks: Array.isArray(raw.racks) ? raw.racks : [],
    zones,
    notes,
    specs,
    scenes: cleanScenes(raw.scenes, new Set(nodes.map((n) => n.id))),
    nodes,
    edges,
  };
}

/**
 * 손상되었거나 손으로 고친 파일 보정: data·포트 목록이 없는 장비, 중복 id,
 * 잘못된 페이지(→ 첫 페이지)
 */
function sanitizeNodes(list: unknown[], firstPage: string, pageIds: Set<string>): DeviceNode[] {
  const seen = new Set<string>();
  const out: DeviceNode[] = [];
  for (const item of list) {
    const n = item as Partial<DeviceNode> | null;
    if (!n || typeof n.id !== 'string' || seen.has(n.id)) continue;
    seen.add(n.id);
    const d = (n.data ?? {}) as Partial<DeviceNode['data']>;
    const ports = (Array.isArray(d.ports) ? d.ports : [])
      .filter((p) => p && typeof p.id === 'string')
      .map((p) => ({ ...p, name: p.name ?? p.id, dir: p.dir === 'out' || p.dir === 'io' ? p.dir : 'in', signal: p.signal || 'HDMI' }));
    out.push({
      id: n.id,
      type: 'device',
      position: { x: Number(n.position?.x) || 0, y: Number(n.position?.y) || 0 },
      data: {
        ...d,
        name: d.name ?? tr('이름 없음'),
        model: d.model ?? '',
        location: d.location ?? '',
        category: d.category ?? '',
        ports,
        pageId: d.pageId && pageIds.has(d.pageId) ? d.pageId : firstPage,
        ...(d.faces ? { faces: cleanFaces(d.faces) } : {}),
      },
    } as DeviceNode);
    // 실물 크기: 양수 mm 세 개가 아니면 뺌
    const z = out[out.length - 1].data.size3d;
    if (z && !([z.w, z.h, z.d].every((v) => Number.isFinite(v) && v > 0 && v < 100000))) delete out[out.length - 1].data.size3d;
  }
  return out;
}

/** 3D 면 사진: 그림(data:image/)만 남기고, 하나도 없으면 뺌 */
function cleanFaces(f: unknown): DeviceFaces | undefined {
  if (!f || typeof f !== 'object') return undefined;
  const src = f as Record<string, unknown>;
  const out: DeviceFaces = {};
  for (const k of FACE_KEYS) if (typeof src[k] === 'string' && (src[k] as string).startsWith('data:image/')) out[k] = src[k] as string;
  if (typeof src.color === 'string' && /^#[0-9a-f]{6}$/i.test(src.color)) out.color = src.color;
  return Object.keys(out).length ? out : undefined;
}

/** 없는 장비·포트를 가리키는 케이블은 버리고, 빠진 케이블 정보는 기본값으로 */
function sanitizeEdges(list: unknown[], nodes: DeviceNode[]): CableEdge[] {
  const ports = new Map(nodes.map((n) => [n.id, new Set(n.data.ports.map((p) => p.id))]));
  const seen = new Set<string>();
  const out: CableEdge[] = [];
  for (const item of list) {
    const e = item as Partial<CableEdge> | null;
    if (!e || typeof e.id !== 'string' || seen.has(e.id) || !e.source || !e.target) continue;
    if (!ports.get(e.source)?.has(e.sourceHandle ?? '') || !ports.get(e.target)?.has(e.targetHandle ?? '')) continue;
    seen.add(e.id);
    const d = (e.data ?? {}) as Partial<CableData>;
    const signal = d.signal || nodes.find((n) => n.id === e.source)?.data.ports.find((p) => p.id === e.sourceHandle)?.signal || 'HDMI';
    const def = signalDef(signal);
    out.push({
      id: e.id,
      source: e.source,
      sourceHandle: e.sourceHandle,
      target: e.target,
      targetHandle: e.targetHandle,
      data: {
        ...d,
        cableNo: String(d.cableNo ?? ''),
        signal,
        cableType: d.cableType ?? '',
        connectorA: d.connectorA ?? def.connector,
        connectorB: d.connectorB ?? def.connector,
        lengthM: typeof d.lengthM === 'number' && Number.isFinite(d.lengthM) ? d.lengthM : null,
        note: d.note ?? '',
      },
    } as CableEdge);
  }
  return out;
}

interface V1Edge {
  id: string; source: string; sourceHandle: string; target: string; targetHandle: string;
  data: { cableNo: string; length?: string; signal: string; note?: string };
}

/** v1: 길이가 문자열("5m"), 커넥터·케이블 종류 없음 → v2 */
function migrateV1(raw: { title: string; nodes: DeviceNode[]; edges: V1Edge[] }) {
  return {
    version: 2,
    title: raw.title,
    meta: emptyMeta(),
    nodes: raw.nodes,
    edges: raw.edges.map((e) => {
      const def = signalDef(e.data.signal);
      const n = parseFloat(String(e.data.length ?? '').replace(/[^\d.]/g, ''));
      return {
        ...e,
        data: {
          cableNo: e.data.cableNo,
          signal: e.data.signal,
          cableType: '',
          connectorA: def.connector,
          connectorB: def.connector,
          lengthM: Number.isFinite(n) ? n : null,
          note: e.data.note ?? '',
        },
      };
    }),
  };
}

export const emptyDoc = (): DiagramDoc => ({ version: DOC_VERSION, title: tr('새 배선도'), meta: emptyMeta(), pages: [FIRST_PAGE], racks: [], zones: [], notes: [], specs: [], scenes: [], nodes: [], edges: [] });
