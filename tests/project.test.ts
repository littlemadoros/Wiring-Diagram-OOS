/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/** 프로젝트 (v1.27): 도면번호 규칙, 프로젝트 전체 케이블 번호 */
import { describe, expect, it } from 'vitest';
import { nextCableNo } from '../src/lib/graph';
import { parseDoc } from '../src/lib/doc';
import {
  applyProjectToMeta,
  cableConflicts,
  cleanCode,
  emptyProject,
  formatDrawingNo,
  nextSeq,
  projectCableFloor,
  projectDuplicates,
  renumberConflicts,
  syncRef,
  type Project,
  type ProjectCableUse,
} from '../src/lib/project';
import { emptyMeta, type CableEdge } from '../src/types';

const cable = (id: string, cableNo: string, marks: string[] = []): CableEdge => ({
  id,
  source: 'a',
  target: 'b',
  data: { cableNo, signal: 'HDMI', cableType: '', connectorA: '', connectorB: '', lengthM: null, note: '', ...(marks.length ? { wires: marks.map((m, i) => ({ a: String(i + 1), b: String(i + 1), mark: m })) } : {}) },
});
const proj: Project = { ...emptyProject(), id: 'p1', code: 'MH26', name: '메인홀 리뉴얼', site: '메인홀', client: '그랜드', titleDefaults: { author: '작은항해자' } };
const uses: ProjectCableUse[] = [
  { id: 'd1', title: '장비실', drawingNo: 'MH26-AV-001', cableNos: ['C-001', 'C-002', 'C-010-A'] },
  { id: 'd2', title: '관제실', drawingNo: 'MH26-NW-001', cableNos: ['C-011', 'C-002'] },
];

describe('도면번호 규칙', () => {
  it('토큰: {code} {disc} {seq:3}, 분야 없으면 구분자째 빠짐', () => {
    expect(formatDrawingNo('{code}-{disc}-{seq:3}', { code: 'MH26', disc: 'AV', seq: 7 })).toBe('MH26-AV-007');
    expect(formatDrawingNo('{code}-{disc}-{seq:3}', { code: 'MH26', seq: 2 })).toBe('MH26-002');
    expect(formatDrawingNo('{disc}{seq:2}/{code}', { code: 'X', disc: 'EL', seq: 3 })).toBe('EL03/X');
    expect(formatDrawingNo('', { code: 'A', disc: 'CS', seq: 12 })).toBe('A-CS-012');
  });
  it('다음 일련번호는 같은 프로젝트·분야 안에서만, 자기 자신 제외', () => {
    const ds = [
      { id: 'a', projectId: 'p1', discipline: 'AV', seq: 1 },
      { id: 'b', projectId: 'p1', discipline: 'AV', seq: 4 },
      { id: 'c', projectId: 'p1', discipline: 'NW', seq: 9 },
      { id: 'd', projectId: 'p2', discipline: 'AV', seq: 20 },
    ];
    expect(nextSeq(ds, 'p1', 'AV')).toBe(5);
    expect(nextSeq(ds, 'p1', 'AV', 'b')).toBe(2);
    expect(nextSeq(ds, 'p1', 'EL')).toBe(1);
  });
  it('프로젝트 번호 정리', () => expect(cleanCode('  MH 26/A ')).toBe('MH-26-A'));
});

describe('도면에 프로젝트 적용', () => {
  it('현장·작성자 기본값, 도면번호 새로', () => {
    const p = applyProjectToMeta({ ...emptyMeta(), drawingNo: 'OLD' }, proj, 'AV', 3, { renumber: true });
    expect(p).toMatchObject({ project: { id: 'p1', code: 'MH26', client: '그랜드', discipline: 'AV', seq: 3 }, site: '메인홀', author: '작은항해자', drawingNo: 'MH26-AV-003' });
    expect(applyProjectToMeta({ ...emptyMeta(), author: '다른 사람', drawingNo: 'OLD' }, proj, 'AV', 3, { renumber: false })).not.toHaveProperty('drawingNo');
    expect(applyProjectToMeta({ ...emptyMeta(), author: '다른 사람' }, proj, undefined, undefined, { renumber: true })).not.toHaveProperty('author');
  });
  it('보관함 쪽 이름이 바뀌면 사본 갱신, 같으면 null', () => {
    const ref = { id: 'p1', code: 'MH26', name: '메인홀 리뉴얼', client: '그랜드', discipline: 'AV', seq: 1 };
    expect(syncRef(ref, proj)).toBeNull();
    expect(syncRef(ref, { ...proj, name: '메인홀 2차', client: '' })).toEqual({ id: 'p1', code: 'MH26', name: '메인홀 2차', discipline: 'AV', seq: 1 });
  });
  it('파일 읽기: 잘못된 프로젝트 사본은 버림', () => {
    const base = { version: 8, title: 'x', racks: [], zones: [], pages: [{ id: 'p', name: '1' }], nodes: [], edges: [] };
    expect(parseDoc(JSON.stringify({ ...base, meta: { project: { id: 'p1', code: 'MH26', name: 'n', seq: -1, discipline: 3 } } })).meta.project).toEqual({ id: 'p1', code: 'MH26', name: 'n' });
    expect(parseDoc(JSON.stringify({ ...base, meta: { project: { code: 'x' } } })).meta.project).toBeUndefined();
  });
});

describe('케이블 번호: 프로젝트 전체에서 겹치지 않게', () => {
  it('새 번호는 다른 도면의 가장 큰 번호 다음', () => {
    const floor = projectCableFloor(uses);
    expect(floor).toBe(11);
    expect(nextCableNo([cable('e1', 'C-003')], floor)).toBe('C-012');
    expect(nextCableNo([cable('e1', 'C-030')], floor)).toBe('C-031');
    expect(nextCableNo([], 0)).toBe('C-001');
  });
  it('겹침 찾기 → 겹친 것만 새 번호, 선 번호도 따라감', () => {
    const edges = [cable('e1', 'C-001', ['C-001-1', 'C-001-2', 'W9']), cable('e2', 'C-005'), cable('e3', 'C-011')];
    expect(cableConflicts(edges, uses).map((c) => [c.cableNo, c.other])).toEqual([['C-001', 'MH26-AV-001'], ['C-011', 'MH26-NW-001']]);
    const r = renumberConflicts(edges, uses);
    expect(r.renamed).toEqual([['C-001', 'C-012'], ['C-011', 'C-013']]);
    expect(r.edges.map((e) => e.data!.cableNo)).toEqual(['C-012', 'C-005', 'C-013']);
    expect(r.edges[0].data!.wires!.map((w) => w.mark)).toEqual(['C-012-1', 'C-012-2', 'W9']);
    expect(renumberConflicts([cable('e9', 'C-050')], uses).renamed).toEqual([]);
  });
  it('프로젝트 점검: 도면끼리 겹친 번호', () => {
    expect(projectDuplicates(uses)).toEqual([{ cableNo: 'C-002', drawings: ['MH26-AV-001', 'MH26-NW-001'] }]);
  });
});
