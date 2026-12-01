/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 프로젝트 (v1.27): 보관함의 프로젝트 목록, 지금 도면의 프로젝트 지정·도면번호,
 * 같은 프로젝트 다른 도면의 케이블 번호 (새 번호가 겹치지 않게)
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { desktop } from '../lib/fileio';
import {
  applyProjectToMeta,
  cableConflicts,
  disciplinesOf,
  formatDrawingNo,
  nextSeq,
  patternOf,
  projectCableFloor,
  renumberConflicts,
  syncRef,
  type Project,
  type ProjectCableUse,
} from '../lib/project';
import type { CableEdge, DiagramMeta } from '../types';
import type { EditorState } from './editorState';
import { tr } from '../i18n';

export type ProjectsCtx = Pick<EditorState, 'meta' | 'setMeta' | 'edges' | 'setEdges' | 'libVer' | 'notify'>;

export function useProjects(c: ProjectsCtx) {
  const { meta, setMeta, edges, setEdges, libVer, notify } = c;
  const api = desktop?.library;
  const [projects, setProjects] = useState<Project[]>([]);
  const [cableUses, setCableUses] = useState<ProjectCableUse[]>([]);
  const metaRef = useRef(meta);
  const edgesRef = useRef(edges);
  metaRef.current = meta;
  edgesRef.current = edges;

  const reloadProjects = useCallback(async () => {
    if (!api?.projects) return;
    try {
      setProjects(await api.projects());
    } catch {
      /* 보관함을 못 열면 프로젝트 없이 */
    }
  }, [api]);
  useEffect(() => {
    reloadProjects();
  }, [reloadProjects, libVer]);

  const pid = meta.project?.id ?? null;
  const project = useMemo(() => (meta.project ? (projects.find((p) => p.id === meta.project!.id) ?? projects.find((p) => p.code === meta.project!.code) ?? null) : null), [projects, meta.project]);

  const refreshCables = useCallback(async () => {
    const id = project?.id;
    if (!api?.projectCables || !id) return setCableUses([]);
    try {
      setCableUses(await api.projectCables(id, metaRef.current.docId));
    } catch {
      setCableUses([]);
    }
  }, [api, project?.id]);
  useEffect(() => {
    refreshCables();
  }, [refreshCables, meta.docId, libVer]);

  // 보관함에서 프로젝트 이름·발주처를 고쳤으면 표제란 사본도 맞춤
  useEffect(() => {
    if (!project || !meta.project) return;
    const next = syncRef(meta.project, project);
    if (next) setMeta((m) => ({ ...m, project: next }));
  }, [project, meta.project, setMeta]);

  /** 다른 도면이 쓴 가장 큰 케이블 번호: 새 케이블·붙여넣기·CSV 가져오기 번호는 그 다음부터 */
  const cableFloor = useMemo(() => projectCableFloor(cableUses), [cableUses]);
  const conflicts = useMemo(() => cableConflicts(edges, cableUses), [edges, cableUses]);

  const fixConflicts = (uses = cableUses) => {
    const r = renumberConflicts(edgesRef.current, uses);
    if (!r.renamed.length) return 0;
    setEdges(r.edges as CableEdge[]);
    notify(tr('겹치던 케이블 번호 {0}개를 바꿨습니다: {1}{2}', { 0: r.renamed.length, 1: r.renamed.slice(0, 4).map(([a, b]) => `${a}→${b}`).join(', '), 2: r.renamed.length > 4 ? ' …' : '' }));
    return r.renamed.length;
  };

  /** 지금 도면의 자동 도면번호(사본 기준)와 같은지: 같으면 분야를 바꿀 때 묻지 않고 새로 매김 */
  const isAutoNo = (m: DiagramMeta, p: Project) => !m.drawingNo || (m.project?.seq != null && m.drawingNo === formatDrawingNo(patternOf(p), { code: m.project.code, disc: m.project.discipline, seq: m.project.seq }));

  /**
   * 도면을 프로젝트로 (null → 미분류). 분야·일련번호로 도면번호를 매기고(직접 적은 번호면 물어봄),
   * 다른 도면과 겹치는 케이블 번호가 있으면 새 번호로 바꿀지 물어봄
   */
  const assignProject = async (projectId: string | null, disc?: string, opts: { force?: boolean; quiet?: boolean; fresh?: boolean } = {}) => {
    if (!api) return;
    if (!projectId) {
      setMeta((m) => {
        const { project: _p, ...rest } = m;
        return rest as DiagramMeta;
      });
      setCableUses([]);
      return;
    }
    try {
      let p = projects.find((x) => x.id === projectId) ?? null;
      if (!p) {
        // 방금 보관함에서 만든 프로젝트: 목록도 새로
        p = await api.project(projectId);
        reloadProjects();
      }
      if (!p) return;
      const m0 = metaRef.current;
      const d = disc ?? (m0.project?.id === p.id ? (m0.project.discipline ?? '') : (disciplinesOf(p)[0]?.key ?? ''));
      const same = m0.project?.id === p.id && (m0.project.discipline ?? '') === d && m0.project.seq != null;
      const seq = same ? m0.project!.seq! : nextSeq(await api.list(), p.id, d, m0.docId);
      const auto = formatDrawingNo(patternOf(p), { code: p.code, disc: d || undefined, seq });
      const renumber = opts.force || isAutoNo(m0, p) || (m0.drawingNo !== auto && confirm(tr('도면번호를 \'{0}\' → \'{1}\'(으)로 바꿀까요?\n취소하면 지금 번호를 그대로 둡니다.', { 0: m0.drawingNo, 1: auto })));
      setMeta((m) => ({ ...m, ...applyProjectToMeta(m, p, d || undefined, seq, { renumber, fresh: opts.fresh }) }));
      const uses = await api.projectCables(p.id, m0.docId);
      setCableUses(uses);
      const conf = cableConflicts(edgesRef.current, uses);
      if (conf.length && !opts.quiet && confirm(tr('이 도면의 케이블 번호 {0}개가 프로젝트의 다른 도면과 겹칩니다 ({1}{2}).\n겹치는 것만 새 번호로 바꿀까요?', { 0: conf.length, 1: conf.slice(0, 3).map((x) => `${x.cableNo}: ${x.other}`).join(', '), 2: conf.length > 3 ? ' …' : '' }))) fixConflicts(uses);
      if (m0.project?.id !== p.id) notify(tr('프로젝트 {0} {1}에 넣었습니다. 저장하면 보관함에 반영됩니다', { 0: p.code, 1: p.name }));
    } catch (err) {
      alert((err as Error).message);
    }
  };

  return { projects, project, pid, reloadProjects, cableUses, cableFloor, conflicts, fixConflicts, assignProject, refreshCables };
}
