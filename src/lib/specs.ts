/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 장비 규격(기종 마스터)
 * - 규격 = 기종 공통 항목 (모델·부품번호·포트·핀맵·전원·접지·랙 U·실물 사진 …)
 * - 장비 = 규격 연결(id·버전) + 장비마다 다른 항목 (이름·위치·자산번호·시리얼·IP·랙 위치)
 * - 규격을 고쳐도 도면은 자동으로 바뀌지 않음. "갱신 가능"으로 알려 주고, 미리 보기 후 적용
 * - 장비에서 규격 항목을 직접 고치면 "덮어씀"으로 기록 → 갱신 때 그대로 둠
 */
import { desktop } from './fileio';
import { remapEdges } from './swap';
import { USER_CATEGORY, type DeviceTemplate } from '../templates';
import { SPEC_FIELDS, type CableEdge, type DeviceNode, type DeviceSpec, type Port, type SpecData, type SpecField, type SpecInfo } from '../types';
import { tr } from '../i18n';

export const SPEC_CATEGORY = '규격'; // 분류 이름(데이터) — 화면에서만 tr()

export const SPEC_FIELD_LABEL: Record<SpecField, string> = {
  category: '분류',
  model: tr('모델'),
  partNo: tr('부품번호'),
  ports: tr('포트·핀맵'),
  powerW: tr('소비전력'),
  firmware: tr('펌웨어'),
  passthrough: tr('패치 패널'),
  ground: tr('접지'),
  terminal: tr('단자대'),
  harness: tr('하네스'),
  harnessWires: tr('하네스 결선'),
  panel: tr('실물 사진'),
  heightU: tr('랙 높이(U)'),
  icon: '아이콘',
  size3d: tr('크기'),
  faces: tr('3D 면 사진'),
};

export const newSpecId = () => `spec-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** 비어 있는 값은 "없음"과 같게 */
const blank = (v: unknown) => v == null || v === '' || v === false || (Array.isArray(v) && v.length === 0);
const sameField = (a: unknown, b: unknown) => (blank(a) && blank(b)) || same(a, b);

/** 장비에서 규격 항목만 뽑기 */
export function specDataOf(data: DeviceNode['data']): SpecData {
  const out: Record<string, unknown> = {};
  for (const f of SPEC_FIELDS) {
    const v = data[f];
    if (!blank(v)) out[f] = structuredClone(v);
  }
  if (!out.ports) out.ports = [];
  return out as SpecData;
}

export function specFromNode(node: DeviceNode, meta: { id?: string; ver?: number; title?: string; maker?: string; note?: string } = {}): DeviceSpec {
  const d = node.data;
  return {
    id: meta.id ?? newSpecId(),
    ver: meta.ver ?? 1,
    title: meta.title?.trim() || [d.model, d.name].filter(Boolean).join(' ') || tr('이름 없는 규격'),
    ...(meta.maker ? { maker: meta.maker } : {}),
    ...(meta.note ? { note: meta.note } : {}),
    name: d.name,
    data: specDataOf(d),
    updatedAt: new Date().toISOString(),
  };
}

/** 규격별 최신 버전 */
export function latestSpecs(pool: DeviceSpec[]) {
  const m = new Map<string, DeviceSpec>();
  for (const s of pool) {
    const cur = m.get(s.id);
    if (!cur || s.ver > cur.ver) m.set(s.id, s);
  }
  return m;
}

export const findSpec = (pool: DeviceSpec[], id: string, ver: number) => pool.find((s) => s.id === id && s.ver === ver);

/** 도면에 넣을 규격 사본: 장비가 실제로 가리키는 버전만 */
export function embedSpecs(nodes: DeviceNode[], ...pools: DeviceSpec[][]): DeviceSpec[] {
  const want = new Map<string, { id: string; ver: number }>();
  for (const n of nodes) {
    const l = n.data.spec;
    if (l) want.set(`${l.id}@${l.ver}`, l);
  }
  const out: DeviceSpec[] = [];
  for (const { id, ver } of want.values()) {
    for (const pool of pools) {
      const s = findSpec(pool, id, ver);
      if (s) {
        out.push(s);
        break;
      }
    }
  }
  return out.sort((a, b) => a.id.localeCompare(b.id) || a.ver - b.ver);
}

/** 팔레트·빠른 추가용 템플릿: 대분류 묶음에 들어감, 고치기·지우기 가능 (장비 라이브러리) */
export function specToTemplate(s: DeviceSpec): DeviceTemplate {
  const d = structuredClone(s.data);
  return {
    key: `spec:${s.id}`,
    category: d.category || USER_CATEGORY,
    icon: d.icon || '◆',
    label: s.title,
    badge: `v${s.ver}`,
    user: true,
    defaults: {
      ...d,
      category: d.category || USER_CATEGORY,
      name: s.name || s.title,
      model: d.model ?? '',
      ports: d.ports ?? [],
      ...(d.panel ? { panelView: true } : {}),
      spec: { id: s.id, ver: s.ver },
    },
  };
}

/** 템플릿 키 → 규격 id (장비 라이브러리 항목이면) */
export const specIdOfKey = (key: string) => (key.startsWith('spec:') ? key.slice(5) : null);

/**
 * 장비 속성 변경 → 규격 항목을 규격과 다르게 바꿨으면 "덮어씀"에 추가.
 * 규격 원본(pool)과 비교해 같아지면 덮어씀에서 뺌
 */
export function trackOverrides(data: DeviceNode['data'], patch: Partial<DeviceNode['data']>, pool: DeviceSpec[]) {
  const link = data.spec;
  if (!link) return undefined;
  const fields = (Object.keys(patch) as string[]).filter((k): k is SpecField => (SPEC_FIELDS as readonly string[]).includes(k));
  if (!fields.length) return undefined;
  const spec = findSpec(pool, link.id, link.ver);
  const set = new Set(link.overrides ?? []);
  for (const f of fields) {
    const base = spec ? spec.data[f] : data[f];
    if (sameField((patch as Record<string, unknown>)[f], base)) set.delete(f);
    else set.add(f);
  }
  const overrides = SPEC_FIELDS.filter((f) => set.has(f));
  if (same(overrides, link.overrides ?? [])) return undefined;
  return { ...link, overrides: overrides.length ? overrides : undefined };
}

export interface SpecChange {
  field: SpecField;
  label: string;
  /** 사람이 읽는 변경 설명 */
  detail: string;
  /** 덮어씀이라 그대로 두는 항목 */
  kept?: boolean;
}

const short = (v: unknown) => {
  if (blank(v)) return tr('없음');
  if (typeof v === 'object') return tr('변경');
  return String(v);
};

function portDiff(a: Port[], b: Port[]) {
  const key = (p: Port) => `${p.dir}|${p.name}`;
  const ak = new Set(a.map(key));
  const bk = new Set(b.map(key));
  const added = b.filter((p) => !ak.has(key(p))).map((p) => p.name);
  const removed = a.filter((p) => !bk.has(key(p))).map((p) => p.name);
  const changed = b.filter((p) => {
    const o = a.find((x) => key(x) === key(p));
    if (!o) return false;
    const strip = ({ id: _id, ...rest }: Port) => rest;
    return !same(strip(o), strip(p));
  }).map((p) => p.name);
  const parts = [added.length && tr('추가 {0}', { 0: added.join(', ') }), removed.length && tr('삭제 {0}', { 0: removed.join(', ') }), changed.length && tr('수정 {0}', { 0: changed.join(', ') })].filter(Boolean);
  return parts.join(' · ') || tr('순서·id 변경');
}

/** 규격을 적용하면 바뀌는 항목 */
export function specChanges(node: DeviceNode, spec: DeviceSpec, keepOverrides = true): SpecChange[] {
  const over = new Set(keepOverrides ? node.data.spec?.overrides ?? [] : []);
  const out: SpecChange[] = [];
  for (const f of SPEC_FIELDS) {
    const cur = node.data[f];
    const next = spec.data[f];
    if (sameField(cur, next)) continue;
    // 하네스는 선 번호만 다르면 바뀌는 것 없음 (적용 때 선 번호 유지)
    if (f === 'harnessWires') {
      const strip = (v: unknown) => (Array.isArray(v) ? v.map(({ mark: _m, ...w }) => w) : v);
      if (sameField(strip(cur), strip(next))) continue;
    }
    const detail = f === 'ports' ? portDiff(node.data.ports, (next as Port[]) ?? []) : f === 'panel' || f === 'ground' || f === 'terminal' || f === 'harnessWires' ? tr('변경') : `${short(cur)} → ${short(next)}`;
    out.push({ field: f, label: SPEC_FIELD_LABEL[f], detail, ...(over.has(f) ? { kept: true } : {}) });
  }
  return out;
}

/**
 * 규격 적용: 규격 항목을 규격대로 (덮어쓴 항목은 keepOverrides면 그대로),
 * 포트가 바뀌면 케이블은 이름·신호로 짝을 찾아 옮기고 짝이 없으면 해제
 */
export function applySpec(node: DeviceNode, spec: DeviceSpec, edges: CableEdge[], keepOverrides = true) {
  const over = new Set(keepOverrides ? node.data.spec?.overrides ?? [] : []);
  const data: Record<string, unknown> = { ...node.data };
  for (const f of SPEC_FIELDS) {
    if (over.has(f)) continue;
    const v = spec.data[f];
    if (blank(v)) {
      if (f === 'ports') data.ports = [];
      else delete data[f];
    } else data[f] = structuredClone(v);
  }
  if (!data.panel) delete data.panelView;
  // 하네스 선 번호(자동 부여한 표기)는 장비마다의 값이라, 같은 결선이면 그대로 둠
  if (!over.has('harnessWires') && Array.isArray(data.harnessWires) && node.data.harnessWires?.length) {
    const k = (w: { ap: string; a: string; bp: string; b: string }) => `${w.ap}|${w.a}|${w.bp}|${w.b}`;
    const marks = new Map(node.data.harnessWires.filter((w) => w.mark).map((w) => [k(w), w.mark]));
    data.harnessWires = (data.harnessWires as NonNullable<DeviceNode['data']['harnessWires']>).map((w) => (marks.has(k(w)) ? { ...w, mark: marks.get(k(w)) } : w));
  }
  const keptOver = [...over].filter((f) => (SPEC_FIELDS as readonly string[]).includes(f)) as SpecField[];
  data.spec = { id: spec.id, ver: spec.ver, ...(keptOver.length ? { overrides: keptOver } : {}) };
  const newPorts = data.ports as Port[];
  let res = { edges, kept: 0, dropped: 0 };
  if (!same(node.data.ports, newPorts)) res = remapEdges(node.id, node.data.ports, newPorts, edges);
  return { node: { ...node, data: data as DeviceNode['data'] }, edges: res.edges, dropped: res.dropped };
}

/** 장비 상태: 규격 없음 / 최신 / 갱신 가능 / 라이브러리에 없음 */
export function specStatus(node: DeviceNode, latest: Map<string, DeviceSpec>) {
  const l = node.data.spec;
  if (!l) return 'none' as const;
  const s = latest.get(l.id);
  if (!s) return 'missing' as const;
  return s.ver > l.ver ? ('outdated' as const) : ('current' as const);
}

/** 기종별 수량 (부품 목록) */
export function specBom(nodes: DeviceNode[], pool: DeviceSpec[], pageName: (id?: string) => string) {
  const latest = latestSpecs(pool);
  const rows = new Map<string, { title: string; maker: string; model: string; partNo: string; count: number; vers: Set<number>; pages: Set<string> }>();
  for (const n of nodes) {
    if (n.data.harness || n.data.terminal) continue;
    const l = n.data.spec;
    const s = l ? findSpec(pool, l.id, l.ver) ?? latest.get(l.id) : undefined;
    const key = l ? `spec|${l.id}` : `model|${n.data.model}|${n.data.partNo ?? ''}`;
    const r = rows.get(key) ?? { title: s?.title ?? tr('(규격 없음)'), maker: s?.maker ?? '', model: n.data.model, partNo: n.data.partNo ?? '', count: 0, vers: new Set<number>(), pages: new Set<string>() };
    r.count += 1;
    if (l) r.vers.add(l.ver);
    r.pages.add(pageName(n.data.pageId));
    rows.set(key, r);
  }
  return [...rows.values()]
    .map((r) => ({ ...r, vers: [...r.vers].sort((a, b) => a - b).map((v) => `v${v}`).join(', '), pages: [...r.pages].join(', ') }))
    .sort((a, b) => (a.title === '(규격 없음)' ? 1 : 0) - (b.title === '(규격 없음)' ? 1 : 0) || a.title.localeCompare(b.title, 'ko', { numeric: true }) || a.model.localeCompare(b.model, 'ko'));
}

// ── 라이브러리 저장 (PC마다: 사용자 데이터 폴더/specs.json, 브라우저는 localStorage) ──
const LS_KEY = 'wiring-diagram:specs:v1';
const FILE_KIND = 'wiring-diagram-specs';
/** 규격마다 보관하는 최근 버전 수 */
export const KEEP_VERSIONS = 10;

export const specsToFile = (list: DeviceSpec[]) => JSON.stringify({ kind: FILE_KIND, version: 1, specs: list }, null, 1);

export function parseSpecFile(text: string): DeviceSpec[] {
  const raw = JSON.parse(text);
  if (raw?.kind !== FILE_KIND || !Array.isArray(raw.specs)) throw new Error(tr('장비 규격 파일이 아닙니다.'));
  return (raw.specs as DeviceSpec[])
    .filter((s) => s && typeof s.id === 'string' && Number.isFinite(s.ver) && s.data && typeof s.data === 'object')
    .map((s) => {
      const info = cleanSpecInfo(s.info);
      const { info: _raw, ...rest } = s;
      return { ...rest, title: String(s.title ?? s.id), name: String(s.name ?? s.title ?? ''), data: { ...s.data, ports: Array.isArray(s.data.ports) ? s.data.ports : [] }, ...(info ? { info } : {}) };
    });
}

/** 합치기: 같은 id·버전이면 그대로, 없는 버전은 추가. 규격마다 최근 KEEP_VERSIONS개 */
export function mergeSpecs(current: DeviceSpec[], incoming: DeviceSpec[]) {
  const map = new Map(current.map((s) => [`${s.id}@${s.ver}`, s]));
  let added = 0;
  for (const s of incoming) {
    const k = `${s.id}@${s.ver}`;
    if (!map.has(k)) {
      map.set(k, s);
      added += 1;
    }
  }
  return { list: prune([...map.values()]), added };
}

export function prune(list: DeviceSpec[]) {
  const byId = new Map<string, DeviceSpec[]>();
  for (const s of list) byId.set(s.id, [...(byId.get(s.id) ?? []), s]);
  return [...byId.values()].flatMap((v) => v.sort((a, b) => b.ver - a.ver).slice(0, KEEP_VERSIONS));
}

/** 라이브러리 파일을 읽지 못하면 error에 이유 (빈 목록으로 시작, 다음 저장 때 손상 파일은 따로 남김) */
export async function loadSpecs(): Promise<{ list: DeviceSpec[]; error?: string }> {
  try {
    const raw = desktop ? await desktop.readSpecs() : localStorage.getItem(LS_KEY);
    return { list: raw ? parseSpecFile(raw) : [] };
  } catch (e) {
    return { list: [], error: e instanceof Error ? e.message : String(e) };
  }
}

async function writeNow(list: DeviceSpec[]) {
  const text = specsToFile(list);
  if (desktop) await desktop.writeSpecs(text);
  else localStorage.setItem(LS_KEY, text);
}

// 저장은 한 줄로 세워 순서대로 (늦게 시작한 저장이 먼저 끝나 옛 내용으로 덮이는 일 방지).
// 이름 입력처럼 빠르게 이어지는 변경은 delay 동안 모아서 한 번에
let chain: Promise<void> = Promise.resolve();
let timer: ReturnType<typeof setTimeout> | null = null;
let pending: { list: DeviceSpec[]; resolve: () => void; reject: (e: unknown) => void }[] = [];

export function saveSpecs(list: DeviceSpec[], delay = 0): Promise<void> {
  return new Promise((resolve, reject) => {
    pending.push({ list, resolve, reject });
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      const batch = pending;
      pending = [];
      const last = batch[batch.length - 1].list;
      chain = chain
        .then(() => writeNow(last))
        .then(
          () => batch.forEach((b) => b.resolve()),
          (e) => batch.forEach((b) => b.reject(e)),
        );
    }, delay);
  });
}

// ── 라이브러리 관리 항목 (v1.25) ──────────────────

const txt = (v: unknown, max = 200) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);

/** 파일에서 읽은 관리 정보 검사 (빈 칸은 뺌). 아무것도 없으면 undefined */
export function cleanSpecInfo(raw: unknown): SpecInfo | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>;
  const out: SpecInfo = {
    code: txt(o.code, 60),
    sub: txt(o.sub, 60),
    voltage: txt(o.voltage, 60),
    powerConnector: txt(o.powerConnector, 60),
    weightKg: num(o.weightKg),
    supplier: txt(o.supplier),
    price: num(o.price),
    erpCode: txt(o.erpCode, 60),
    warrantyM: num(o.warrantyM),
    status: o.status === 'discontinued' ? 'discontinued' : undefined,
    discontinuedAt: typeof o.discontinuedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.discontinuedAt) ? o.discontinuedAt : undefined,
    replacedBy: txt(o.replacedBy, 80),
    manual: txt(o.manual, 500),
  };
  for (const k of Object.keys(out) as (keyof SpecInfo)[]) if (out[k] === undefined) delete out[k];
  return Object.keys(out).length ? out : undefined;
}

export const isDiscontinued = (s: Pick<DeviceSpec, 'info'> | undefined) => s?.info?.status === 'discontinued';

/** 기종 코드 제안: 제조사-모델 (대문자, 영문·숫자·하이픈), 겹치면 -2, -3 */
export function suggestCode(maker: string | undefined, model: string, title: string, taken: Iterable<string> = []) {
  const clean = (v: string) => v.normalize('NFKC').toUpperCase().replace(/[^A-Z0-9가-힣]+/g, '').slice(0, 24);
  const parts = [maker, model].map((v) => clean(v ?? '')).filter(Boolean);
  let base = parts.join('-') || clean(title) || 'EQ';
  if (!/[A-Z0-9]/.test(base)) base = clean(title) || 'EQ';
  const used = new Set([...taken].map((c) => c.toUpperCase()));
  let code = base;
  for (let i = 2; used.has(code); i++) code = `${base}-${i}`;
  return code;
}

/** 관리 정보 고치기: 모든 버전에 같이 (버전은 그대로) */
export function patchSpecInfo(list: DeviceSpec[], id: string, patch: Partial<SpecInfo>): DeviceSpec[] {
  return list.map((s) => {
    if (s.id !== id) return s;
    const info = cleanSpecInfo({ ...s.info, ...patch });
    const { info: _old, ...rest } = s;
    return info ? { ...rest, info } : rest;
  });
}

/** 코드가 없는 규격에 기종 코드 채우기 (가져오기·변환 뒤) */
export function fillCodes(list: DeviceSpec[]): DeviceSpec[] {
  const latest = latestSpecs(list);
  const taken = new Set([...latest.values()].map((s) => s.info?.code).filter((c): c is string => !!c));
  const codes = new Map<string, string>();
  for (const s of latest.values()) {
    if (s.info?.code) continue;
    const c = suggestCode(s.maker, s.data.model ?? '', s.title, taken);
    taken.add(c);
    codes.set(s.id, c);
  }
  if (!codes.size) return list;
  return list.map((s) => (codes.has(s.id) ? { ...s, info: { ...s.info, code: codes.get(s.id)! } } : s));
}

/** 이 도면에서 단종 기종 장비: 대체 기종이 라이브러리에 있으면 그 규격도 */
export function discontinuedDevices(nodes: DeviceNode[], latest: Map<string, DeviceSpec>) {
  const out: { node: DeviceNode; spec: DeviceSpec; replacement?: DeviceSpec }[] = [];
  for (const n of nodes) {
    const l = n.data.spec;
    const s = l ? latest.get(l.id) : undefined;
    if (!s || !isDiscontinued(s)) continue;
    const r = s.info?.replacedBy ? latest.get(s.info.replacedBy) : undefined;
    out.push({ node: n, spec: s, ...(r && !isDiscontinued(r) ? { replacement: r } : {}) });
  }
  return out;
}

/** 장비에 들어가는 항목(분류·크기 등)을 고쳐 새 버전으로. 바뀐 것이 없으면 그대로 */
export function bumpSpec(list: DeviceSpec[], id: string, patch: Partial<SpecData>, now = new Date()): DeviceSpec[] {
  const cur = latestSpecs(list).get(id);
  if (!cur) return list;
  const data: Record<string, unknown> = { ...cur.data };
  for (const [k, v] of Object.entries(patch)) {
    if (blank(v)) delete data[k];
    else data[k] = v;
  }
  if (!data.ports) data.ports = [];
  if (same(data, cur.data)) return list;
  return [...list, { ...cur, ver: cur.ver + 1, data: data as SpecData, updatedAt: now.toISOString() }];
}
