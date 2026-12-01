/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 프로젝트 (v1.27): 공사 건 단위로 도면을 묶음
 * - 원본은 도면 보관함(SQLite projects 표), 도면에는 ProjectRef 사본
 * - 도면번호 규칙, 표제란 기본값, 프로젝트 전체에서 겹치지 않는 케이블 번호
 */
import { cableNum, formatCableNo } from './graph';
import type { CableEdge, DiagramMeta, Paper, ProjectRef } from '../types';
import { tr } from '../i18n';

export type ProjectStatus = 'plan' | 'design' | 'build' | 'done' | 'maint' | 'closed';
export const PROJECT_STATUS: { key: ProjectStatus; label: string }[] = [
  { key: 'plan', label: tr('계획') },
  { key: 'design', label: tr('설계') },
  { key: 'build', label: tr('시공') },
  { key: 'done', label: tr('준공') },
  { key: 'maint', label: tr('유지보수') },
  { key: 'closed', label: tr('종료') },
];
export const statusLabel = (s: string) => PROJECT_STATUS.find((x) => x.key === s)?.label ?? s;

export type DrawingStatus = 'draft' | 'review' | 'approved' | 'void';
export const DRAWING_STATUS: { key: DrawingStatus; label: string }[] = [
  { key: 'draft', label: tr('작성중') },
  { key: 'review', label: tr('검토중') },
  { key: 'approved', label: tr('승인') },
  { key: 'void', label: tr('폐기') },
];
export const drawingStatusLabel = (s: string) => DRAWING_STATUS.find((x) => x.key === s)?.label ?? tr('작성중');

export interface Discipline {
  key: string;
  label: string;
}
export const DEFAULT_DISCIPLINES: Discipline[] = [
  { key: 'AV', label: tr('영상·음향') },
  { key: 'NW', label: tr('네트워크') },
  { key: 'EL', label: tr('전기') },
  { key: 'CS', label: tr('카지노 장비') },
  { key: 'SC', label: tr('보안·CCTV') },
];
export const DEFAULT_PATTERN = '{code}-{disc}-{seq:3}';

export interface Project {
  id: string;
  /** 프로젝트 번호 (도면번호 앞자리, 중복 불가) */
  code: string;
  name: string;
  site: string;
  client?: string;
  status: ProjectStatus;
  startDate?: string;
  dueDate?: string;
  doneDate?: string;
  manager?: string;
  /** 작성·검토·승인 후보 */
  members?: string[];
  /** 새 도면 표제란 기본값 (환경설정 기본값보다 우선) */
  titleDefaults?: { author?: string; checked?: string; approved?: string; paper?: Paper };
  numbering?: { pattern: string; disciplines: Discipline[] };
  note?: string;
  createdAt?: string;
  updatedAt?: string;
  /** 보관함 목록에서만 (도면 수) */
  drawingCount?: number;
}

/** 프로젝트 안 다른 도면의 케이블 번호 */
export interface ProjectCableUse {
  id: string;
  title: string;
  drawingNo: string;
  cableNos: string[];
}

export const emptyProject = (): Project => ({
  id: '',
  code: '',
  name: '',
  site: '',
  client: '',
  status: 'design',
  members: [],
  titleDefaults: {},
  numbering: { pattern: DEFAULT_PATTERN, disciplines: DEFAULT_DISCIPLINES.map((d) => ({ ...d })) },
});

export const disciplinesOf = (p: Pick<Project, 'numbering'> | null | undefined): Discipline[] => (p?.numbering?.disciplines?.length ? p.numbering.disciplines : DEFAULT_DISCIPLINES);
export const patternOf = (p: Pick<Project, 'numbering'> | null | undefined) => p?.numbering?.pattern?.trim() || DEFAULT_PATTERN;

/** 프로젝트 번호로 쓸 수 있게: 앞뒤 공백, 파일 이름에 못 쓰는 글자 빼기 */
export const cleanCode = (s: string) => s.trim().replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 24);

/**
 * 도면번호 만들기. 토큰: {code} 프로젝트 번호, {disc} 분야, {seq} 일련번호, {seq:3} 세 자리로
 * 분야가 비면 앞뒤 구분자 하나를 같이 뺌 (MH26-AV-001 → MH26-001)
 */
export function formatDrawingNo(pattern: string, v: { code: string; disc?: string; seq: number }) {
  let s = pattern || DEFAULT_PATTERN;
  if (!v.disc) s = s.replace(/[-_. ]?\{disc\}/, '').replace(/\{disc\}[-_. ]?/, '');
  return s
    .replace(/\{code\}/g, v.code)
    .replace(/\{disc\}/g, v.disc ?? '')
    .replace(/\{seq(?::(\d))?\}/g, (_m, d) => String(v.seq).padStart(Number(d ?? 1), '0'));
}

/** 같은 프로젝트·분야의 다음 일련번호 */
export function nextSeq(drawings: { id: string; projectId: string | null; discipline: string; seq: number | null }[], projectId: string, disc: string, exceptId?: string) {
  return drawings.filter((d) => d.projectId === projectId && (d.discipline ?? '') === (disc ?? '') && d.id !== exceptId).reduce((m, d) => Math.max(m, d.seq ?? 0), 0) + 1;
}

/** 도면에 넣을 사본 */
export const projectRef = (p: Project, disc?: string, seq?: number): ProjectRef => ({
  id: p.id,
  code: p.code,
  name: p.name,
  ...(p.client ? { client: p.client } : {}),
  ...(disc ? { discipline: disc } : {}),
  ...(seq ? { seq } : {}),
});

/** 손상·손으로 고친 파일의 프로젝트 사본 보정 */
export function cleanProjectRef(raw: unknown): ProjectRef | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !r.id || typeof r.code !== 'string' || !r.code) return undefined;
  const out: ProjectRef = { id: r.id, code: r.code, name: typeof r.name === 'string' ? r.name : r.code };
  if (typeof r.client === 'string' && r.client) out.client = r.client;
  if (typeof r.discipline === 'string' && r.discipline) out.discipline = r.discipline;
  if (typeof r.seq === 'number' && Number.isFinite(r.seq) && r.seq > 0) out.seq = Math.floor(r.seq);
  return out;
}

/** 보관함의 프로젝트가 바뀌었으면 도면 사본을 맞춤 (바뀐 것이 없으면 null) */
export function syncRef(ref: ProjectRef, p: Project): ProjectRef | null {
  const next: ProjectRef = { ...ref, id: p.id, code: p.code, name: p.name };
  if (p.client) next.client = p.client;
  else delete next.client;
  return JSON.stringify(next) === JSON.stringify(ref) ? null : next;
}

/** 프로젝트를 정했을 때 도면 정보에 채울 값 (비어 있는 칸만 기본값) */
/** fresh: 새 도면 (용지도 프로젝트 기본값) */
export function applyProjectToMeta(meta: DiagramMeta, p: Project, disc: string | undefined, seq: number | undefined, opts: { renumber: boolean; fresh?: boolean }): Partial<DiagramMeta> {
  const patch: Partial<DiagramMeta> = { project: projectRef(p, disc, seq) };
  if (p.site) patch.site = p.site;
  const td = p.titleDefaults ?? {};
  if ((!meta.author || opts.fresh) && td.author) patch.author = td.author;
  if (opts.fresh && td.paper) patch.paper = td.paper;
  if (opts.renumber && seq) patch.drawingNo = formatDrawingNo(patternOf(p), { code: p.code, disc, seq });
  return patch;
}

// ── 케이블 번호: 프로젝트 전체에서 겹치지 않게 ──

/** 다른 도면들이 쓴 번호의 가장 큰 수 (새 번호는 이것과 이 도면 번호 중 큰 수 + 1) */
export const projectCableFloor = (uses: ProjectCableUse[]) => uses.reduce((m, u) => u.cableNos.reduce((mm, no) => Math.max(mm, cableNum(no)), m), 0);

/** 번호 → 그 번호를 쓰는 다른 도면 이름 */
export function cableIndex(uses: ProjectCableUse[]) {
  const idx = new Map<string, string>();
  for (const u of uses) for (const no of u.cableNos) if (!idx.has(no)) idx.set(no, u.drawingNo || u.title || tr('다른 도면'));
  return idx;
}

/** 이 도면의 케이블 중 다른 도면과 번호가 겹치는 것 */
export function cableConflicts(edges: CableEdge[], uses: ProjectCableUse[]) {
  const idx = cableIndex(uses);
  return edges.flatMap((e) => {
    const no = String(e.data?.cableNo ?? '').trim();
    const other = no ? idx.get(no) : undefined;
    return other ? [{ edgeId: e.id, cableNo: no, other }] : [];
  });
}

/**
 * 겹치는 케이블만 새 번호로 (프로젝트 전체 최대 번호 다음부터).
 * 선 번호가 케이블 번호로 시작하면(C-012-1) 같이 바꿈
 */
export function renumberConflicts(edges: CableEdge[], uses: ProjectCableUse[]) {
  const conflicts = new Set(cableConflicts(edges, uses).map((c) => c.edgeId));
  if (!conflicts.size) return { edges, renamed: [] as [string, string][] };
  let n = Math.max(projectCableFloor(uses), ...edges.filter((e) => !conflicts.has(e.id)).map((e) => cableNum(e.data?.cableNo)), 0);
  const renamed: [string, string][] = [];
  const next = edges.map((e) => {
    if (!conflicts.has(e.id) || !e.data) return e;
    const old = e.data.cableNo;
    const no = formatCableNo(++n);
    renamed.push([old, no]);
    const wires = e.data.wires?.map((w) => (w.mark && w.mark.startsWith(`${old}-`) ? { ...w, mark: no + w.mark.slice(old.length) } : w));
    return { ...e, data: { ...e.data, cableNo: no, ...(wires ? { wires } : {}) } };
  });
  return { edges: next, renamed };
}

/** 프로젝트 안 도면끼리 겹치는 번호 (보관함 프로젝트 화면 점검용) */
export function projectDuplicates(uses: ProjectCableUse[]) {
  const by = new Map<string, string[]>();
  for (const u of uses) for (const no of new Set(u.cableNos)) by.set(no, [...(by.get(no) ?? []), u.drawingNo || u.title]);
  return [...by.entries()].filter(([, d]) => d.length > 1).map(([cableNo, drawings]) => ({ cableNo, drawings })).sort((a, b) => a.cableNo.localeCompare(b.cableNo, 'ko', { numeric: true }));
}
