/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { LibDrawing, LibStats, LibraryApi } from '../lib/fileio';
import { DRAWING_STATUS, projectDuplicates, projectRef, statusLabel, type DrawingStatus, type Project } from '../lib/project';
import ProjectDialog from './ProjectDialog';
import { useModalKeys } from './useModalKeys';
import { tr } from '../i18n';

interface Props {
  api: LibraryApi;
  currentId?: string;
  onOpen: (id: string) => void;
  onImportFile: () => void;
  onClose: () => void;
  notify: (msg: string) => void;
  /** 이 프로젝트에 새 도면 (v1.27) */
  onNewInProject?: (projectId: string) => void;
}

export const fmtDate = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
export const fmtBytes = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`);

type Trash = Awaited<ReturnType<LibraryApi['trash']>>;
/** 왼쪽 목록에서 고른 것: 전체 / 미분류 / 프로젝트 id */
type Filter = { kind: 'all' } | { kind: 'none' } | { kind: 'project'; id: string };
const FILTER_KEY = 'wiring-diagram:lib-filter';
const readFilter = (): Filter => {
  try {
    const f = JSON.parse(localStorage.getItem(FILTER_KEY) ?? 'null');
    return f && ['all', 'none', 'project'].includes(f.kind) ? f : { kind: 'all' };
  } catch {
    return { kind: 'all' };
  }
};

/** 도면 보관함: 프로젝트별 도면 목록 (SQLite) */
export default function LibraryDialog({ api, currentId, onOpen, onImportFile, onClose, notify, onNewInProject }: Props) {
  const [list, setList] = useState<LibDrawing[] | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [trash, setTrash] = useState<Trash>([]);
  const [showTrash, setShowTrash] = useState(false);
  const [stats, setStats] = useState<LibStats | null>(null);
  const [q, setQ] = useState('');
  const [author, setAuthor] = useState('');
  const [error, setError] = useState('');
  const [filter, setFilterState] = useState<Filter>(readFilter);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<Project | 'new' | null>(null);
  const [dups, setDups] = useState<{ cableNo: string; drawings: string[] }[]>([]);
  const root = useModalKeys(() => !editing && onClose());

  const setFilter = (f: Filter) => {
    setFilterState(f);
    setChecked(new Set());
    setShowTrash(false);
    try {
      localStorage.setItem(FILTER_KEY, JSON.stringify(f));
    } catch {
      /* 무시 */
    }
  };

  const reload = useCallback(async () => {
    try {
      const [l, t, s, ps] = await Promise.all([api.list(), api.trash(), api.stats(), api.projects ? api.projects() : Promise.resolve([])]);
      setList(l);
      setTrash(t);
      setStats(s);
      setProjects(ps);
      setAuthor((a) => a || s.author);
    } catch (err) {
      setError((err as Error).message);
      setList([]);
    }
  }, [api]);
  useEffect(() => {
    reload();
  }, [reload]);

  const project = filter.kind === 'project' ? (projects.find((p) => p.id === filter.id) ?? null) : null;
  // 고른 프로젝트가 없어졌으면 전체로
  useEffect(() => {
    if (filter.kind === 'project' && list && !projects.some((p) => p.id === filter.id)) setFilterState({ kind: 'all' });
  }, [filter, projects, list]);

  // 프로젝트 안 도면끼리 겹치는 케이블 번호
  useEffect(() => {
    if (!project || !api.projectCables) return setDups([]);
    api.projectCables(project.id, '').then((u) => setDups(projectDuplicates(u)), () => setDups([]));
  }, [api, project, list]);

  const shown = useMemo(() => {
    if (!list) return [];
    const k = q.trim().toLowerCase();
    let l = list;
    if (filter.kind === 'none') l = l.filter((d) => !d.projectId);
    if (filter.kind === 'project') l = l.filter((d) => d.projectId === filter.id);
    if (k) l = l.filter((d) => `${d.title} ${d.drawingNo} ${d.site}`.toLowerCase().includes(k));
    // 프로젝트 안에서는 도면번호 순 (도면 목록표처럼)
    return filter.kind === 'project' ? [...l].sort((a, b) => a.drawingNo.localeCompare(b.drawingNo, 'ko', { numeric: true }) || a.title.localeCompare(b.title, 'ko')) : l;
  }, [list, q, filter]);

  const unassigned = list?.filter((d) => !d.projectId).length ?? 0;
  const projectCableTotal = project ? shown.reduce((s, d) => s + (d.cableCount ?? 0), 0) : 0;

  const run = async (fn: () => Promise<unknown>, msg?: string) => {
    try {
      await fn();
      if (msg) notify(msg);
      reload();
    } catch (err) {
      alert((err as Error).message);
    }
  };

  const toggle = (id: string) => setChecked((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });

  const moveChecked = (target: string) => {
    const ids = [...checked].filter((id) => id !== currentId);
    const skipped = checked.size - ids.length;
    const p = projects.find((x) => x.id === target);
    if (!ids.length) return alert(tr('열려 있는 도면은 여기서 옮기지 않습니다. 오른쪽 도면 정보에서 프로젝트를 고르세요.'));
    if (!confirm(tr('도면 {0}개를 {1} 옮길까요? 도면마다 새 버전으로 저장됩니다.{2}', { 0: ids.length, 1: p ? tr('\'{0} {1}\'(으)로', { 0: p.code, 1: p.name }) : tr('미분류로'), 2: skipped ? tr('\n(열려 있는 도면은 빼고)') : '' }))) return;
    run(async () => {
      const n = await api.assignProject(ids, p ? projectRef(p) : null);
      setChecked(new Set());
      notify(tr('도면 {0}개를 옮겼습니다', { 0: n }));
    });
  };

  const saveProject = async (p: Project) => {
    const saved = await api.saveProject(p);
    setEditing(null);
    notify(editing === 'new' ? tr('프로젝트 {0}을(를) 만들었습니다', { 0: saved.code }) : tr('프로젝트 정보를 저장했습니다'));
    await reload();
    setFilter({ kind: 'project', id: saved.id });
  };

  const deleteProject = (p: Project) => {
    if (!confirm(tr('프로젝트 \'{0} {1}\'을(를) 지울까요?', { 0: p.code, 1: p.name }))) return;
    run(async () => {
      await api.deleteProject(p.id);
      setEditing(null);
      setFilter({ kind: 'all' });
    }, tr('프로젝트를 지웠습니다'));
  };

  const cols = 11;
  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && !editing && onClose()}>
      <div className="modal lib lib--projects" role="dialog" aria-modal="true" aria-label={tr('도면 보관함')} ref={root} onKeyDown={(e) => e.stopPropagation()}>
        <header className="lib__head">
          <h2>{tr('도면 보관함')}</h2>
          <input className="lib__search" autoFocus placeholder={tr('제목·도면번호·현장 검색')} value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn btn--sm" onClick={onImportFile} title={tr('다른 PC에서 받은 .wdg 파일을 열어 보관함에 넣기')}>{tr('.wdg 파일 열기…')}</button>
          <button className="icon-btn" onClick={onClose} aria-label={tr('닫기')}>×</button>
        </header>

        {error && <p className="lib__error">{error}</p>}

        <div className="lib__split">
          <nav className="lib__projects" aria-label={tr('프로젝트')}>
            <button className={`lib__proj${filter.kind === 'all' && !showTrash ? ' is-on' : ''}`} onClick={() => setFilter({ kind: 'all' })}>
              <b>{tr('전체')}</b><small>{list?.length ?? 0}</small>
            </button>
            <h4>{tr('프로젝트')}</h4>
            {projects.length === 0 && <p className="muted lib__proj-empty">{tr('아직 없음')}</p>}
            {projects.map((p) => (
              <button key={p.id} data-project={p.code} className={`lib__proj${filter.kind === 'project' && filter.id === p.id && !showTrash ? ' is-on' : ''}${p.status === 'closed' ? ' is-closed' : ''}`} onClick={() => setFilter({ kind: 'project', id: p.id })} title={`${p.code} ${p.name}${p.site ? ` · ${p.site}` : ''}`}>
                <span className="lib__proj-name"><span className="mono">{p.code}</span> {p.name}</span>
                <small>{statusLabel(p.status)} · {p.drawingCount ?? 0}</small>
              </button>
            ))}
            <button className={`lib__proj${filter.kind === 'none' && !showTrash ? ' is-on' : ''}`} onClick={() => setFilter({ kind: 'none' })}>
              <b>{tr('미분류')}</b><small>{unassigned}</small>
            </button>
            <button className="btn btn--sm lib__proj-add" onClick={() => setEditing('new')}>{tr('+ 새 프로젝트')}</button>
          </nav>

          <div className="lib__main">
            {project && !showTrash && (
              <div className="lib__projhead">
                <div>
                  <b><span className="mono">{project.code}</span> {project.name}</b>
                  <span className="chip">{statusLabel(project.status)}</span>
                  <div className="muted">
                    {[project.site && tr('현장 {0}', { 0: project.site }), project.client && tr('발주 {0}', { 0: project.client }), project.manager && tr('담당 {0}', { 0: project.manager }), project.dueDate && tr('목표 {0}', { 0: project.dueDate })].filter(Boolean).join(' · ') || tr('현장·발주처 미입력')}
                    {tr(' · 도면 {0} · 케이블 {1}', { 0: shown.length, 1: projectCableTotal })}
                  </div>
                  {dups.length > 0 && (
                    <div className="lib__dups" role="alert">{tr('케이블 번호가 도면끼리 겹칩니다: {0} {1} — 도면을 열고 도면 정보의 "겹친 것만 새 번호로"를 누르세요.', { 0: dups.slice(0, 5).map((d) => `${d.cableNo} (${d.drawings.join(', ')})`).join(' · '), 1: dups.length > 5 ? tr(' 외 {0}개', { 0: dups.length - 5 }) : '' })}</div>
                  )}
                </div>
                <div className="lib__projhead-btns">
                  <button className="btn btn--sm" onClick={() => setEditing(project)}>{tr('정보 고치기')}</button>
                  {onNewInProject && <button className="btn btn--sm btn--primary" onClick={() => onNewInProject(project.id)}>{tr('+ 이 프로젝트에 새 도면')}</button>}
                </div>
              </div>
            )}

            <div className="lib__body">
              {!showTrash ? (
                <table className="lib__table">
                  <thead>
                    <tr>
                      <th className="lib__chk" />
                      <th>{tr('도면번호')}</th><th>{tr('제목')}</th>{filter.kind !== 'project' && <th>{tr('프로젝트')}</th>}<th>{tr('분야')}</th><th>{tr('상태')}</th><th>{tr('리비전')}</th><th>{tr('최신')}</th><th>{tr('장비/케이블')}</th><th>{tr('수정')}</th><th />
                    </tr>
                  </thead>
                  <tbody>
                    {list === null && <tr><td colSpan={cols} className="muted">{tr('불러오는 중…')}</td></tr>}
                    {list && shown.length === 0 && (
                      <tr><td colSpan={cols} className="muted">{list.length ? (q ? tr('찾는 도면이 없습니다') : filter.kind === 'project' ? tr('이 프로젝트에 아직 도면이 없습니다. "+ 이 프로젝트에 새 도면"을 누르거나, 다른 목록에서 도면을 골라 옮기세요.') : tr('도면이 없습니다')) : tr('보관함이 비어 있습니다. 도면을 저장(Ctrl+S)하면 여기에 쌓입니다.')}</td></tr>
                    )}
                    {shown.map((d) => {
                      const dp = d.projectId ? projects.find((p) => p.id === d.projectId) : null;
                      return (
                        <tr key={d.id} data-id={d.id} className={`${d.id === currentId ? 'is-current' : ''}${d.status === 'void' ? ' is-void' : ''}`} onDoubleClick={() => onOpen(d.id)}>
                          <td className="lib__chk"><input type="checkbox" aria-label={tr('고르기')} checked={checked.has(d.id)} onChange={() => toggle(d.id)} /></td>
                          <td className="mono">{d.drawingNo}</td>
                          <td><b>{d.title || tr('제목 없음')}</b>{d.id === currentId && <span className="chip">{tr('열려 있음')}</span>}</td>
                          {filter.kind !== 'project' && <td>{dp ? <span title={dp.name} className="mono">{dp.code}</span> : <span className="muted">—</span>}</td>}
                          <td>{d.discipline}</td>
                          <td>
                            <select className="lib__status" aria-label={tr('상태')} value={d.status || 'draft'} onChange={(e) => run(() => api.setDrawingStatus(d.id, e.target.value as DrawingStatus))}>
                              {DRAWING_STATUS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                            </select>
                          </td>
                          <td>{d.revision}</td>
                          <td>v{d.latestVer} <small className="muted">{tr('({0}개)', { 0: d.versionCount })}</small></td>
                          <td>{d.nodeCount} / {d.edgeCount}</td>
                          <td>{fmtDate(d.updatedAt)}</td>
                          <td className="lib__actions">
                            <button className="btn btn--sm btn--primary" onClick={() => onOpen(d.id)}>{tr('열기')}</button>
                            <button className="icon-btn" title={tr('휴지통으로 (버전 기록은 남음)')} disabled={d.id === currentId} onClick={() => confirm(tr('\'{0}\'을(를) 휴지통으로 옮길까요?', { 0: d.title })) && run(() => api.remove(d.id), tr('휴지통으로 옮겼습니다'))}>
                              🗑
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <table className="lib__table">
                  <thead>
                    <tr><th>{tr('제목')}</th><th>{tr('도면번호')}</th><th>{tr('버전')}</th><th>{tr('지운 날')}</th><th /></tr>
                  </thead>
                  <tbody>
                    {trash.length === 0 && <tr><td colSpan={5} className="muted">{tr('휴지통이 비어 있습니다')}</td></tr>}
                    {trash.map((d) => (
                      <tr key={d.id}>
                        <td>{d.title}</td>
                        <td>{d.drawingNo}</td>
                        <td>v{d.latestVer}</td>
                        <td>{fmtDate(d.deletedAt)}</td>
                        <td className="lib__actions">
                          <button className="btn btn--sm" onClick={() => run(() => api.restore(d.id), tr('되살렸습니다'))}>{tr('되살리기')}</button>
                          <button className="btn btn--sm btn--danger-outline" onClick={() => confirm(tr('\'{0}\'과(와) 모든 버전을 완전히 지울까요? 되돌릴 수 없습니다.', { 0: d.title })) && run(() => api.purge(d.id), tr('완전히 지웠습니다'))}>{tr('완전 삭제')}</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            {checked.size > 0 && !showTrash && (
              <div className="lib__bulk">
                <span>{tr('{0}개 고름', { 0: checked.size })}</span>
                <label>{tr('옮길 곳{0}', { 0: ' ' })}
                  <select aria-label={tr('옮길 프로젝트')} defaultValue="" onChange={(e) => { const v = e.target.value; e.target.value = '';
                      if (v) moveChecked(v === '-' ? '' : v);
                    }}>
                    <option value="" disabled>{tr('프로젝트 고르기…')}</option>
                    {projects.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
                    <option value="-">{tr('미분류')}</option>
                  </select>
                </label>
                <button className="btn btn--sm" onClick={() => setChecked(new Set())}>{tr('고르기 취소')}</button>
              </div>
            )}
          </div>
        </div>

        <footer className="lib__foot">
          <label className="lib__author">
            <span>{tr('작성자')}</span>
            <input value={author} placeholder={tr('버전 기록에 남을 이름')} onChange={(e) => setAuthor(e.target.value)} onBlur={() => run(() => api.setAuthor(author.trim()))} />
          </label>
          <button className="btn btn--sm" onClick={() => setShowTrash((v) => !v)}>{showTrash ? tr('← 도면 목록') : tr('휴지통 {0}', { 0: trash.length })}</button>
          <span className="lib__stats muted" title={stats?.file}>
            {stats ? tr('프로젝트 {0} · 도면 {1} · 버전 {2} · 사진 {3} · {4}', { 0: projects.length, 1: stats.drawings, 2: stats.versions, 3: stats.images, 4: fmtBytes(stats.bytes) }) : ''}
          </span>
          <button className="btn btn--sm" onClick={() => run(async () => { const p = await api.backup(); if (p) notify(tr('보관함을 백업했습니다: {0}', { 0: p })); })}>{tr('보관함 백업…')}</button>
        </footer>
        {/* 보관함 창 안에 둠: 보관함의 키 막기(useModalKeys)가 이 창 입력칸을 막지 않게 */}
        {editing && <ProjectDialog project={editing === 'new' ? null : editing} onSave={saveProject} onDelete={editing !== 'new' ? () => deleteProject(editing) : undefined} onClose={() => setEditing(null)} />}
      </div>
    </div>
  );
}
