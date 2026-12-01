/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useState } from 'react';
import { cleanCode, DEFAULT_PATTERN, disciplinesOf, emptyProject, formatDrawingNo, PROJECT_STATUS, type Discipline, type Project, type ProjectStatus } from '../lib/project';
import type { Paper } from '../types';
import { useModalKeys } from './useModalKeys';
import { tr } from '../i18n';

interface Props {
  /** 고칠 프로젝트 (없으면 새로) */
  project?: Project | null;
  onSave: (p: Project) => Promise<void>;
  onDelete?: () => void;
  onClose: () => void;
}

/** 프로젝트 정보: 번호·이름·현장·발주처·상태·기간, 표제란 기본값, 도면번호 규칙·분야 */
export default function ProjectDialog({ project, onSave, onDelete, onClose }: Props) {
  const [p, setP] = useState<Project>(() => {
    const base = emptyProject();
    return project ? { ...base, ...project, titleDefaults: { ...project.titleDefaults }, numbering: { pattern: project.numbering?.pattern || DEFAULT_PATTERN, disciplines: disciplinesOf(project).map((d) => ({ ...d })) } } : base;
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const root = useModalKeys(onClose);
  const set = (patch: Partial<Project>) => setP((x) => ({ ...x, ...patch }));
  const setTd = (patch: Partial<NonNullable<Project['titleDefaults']>>) => setP((x) => ({ ...x, titleDefaults: { ...x.titleDefaults, ...patch } }));
  const discs = p.numbering!.disciplines;
  const setDiscs = (d: Discipline[]) => setP((x) => ({ ...x, numbering: { ...x.numbering!, disciplines: d } }));
  const example = formatDrawingNo(p.numbering!.pattern, { code: cleanCode(p.code) || 'P01', disc: discs[0]?.key, seq: 1 });

  const submit = async () => {
    setError('');
    const out: Project = {
      ...p,
      code: cleanCode(p.code),
      name: p.name.trim(),
      members: (p.members ?? []).map((m) => m.trim()).filter(Boolean),
      numbering: { pattern: p.numbering!.pattern.trim() || DEFAULT_PATTERN, disciplines: discs.map((d) => ({ key: cleanCode(d.key).toUpperCase(), label: d.label.trim() })).filter((d) => d.key) },
    };
    if (!out.code) return setError(tr('프로젝트 번호를 입력하세요. 도면번호 앞자리에 쓰입니다 (예: MH26).'));
    if (!out.name) return setError(tr('프로젝트 이름을 입력하세요.'));
    setBusy(true);
    try {
      await onSave(out);
    } catch (err) {
      setError((err as Error).message.replace(/^.*보관함 오류: /, ''));
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop modal-backdrop--top" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal proj-dlg" role="dialog" aria-modal="true" aria-label={tr('프로젝트 정보')} ref={root} onKeyDown={(e) => e.stopPropagation()}>
        <header className="lib__head">
          <h2>{project ? tr('프로젝트 정보') : tr('새 프로젝트')}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={tr('닫기')}>×</button>
        </header>
        <div className="proj-dlg__body">
          <div className="field-grid">
            <label className="field"><span>{tr('프로젝트 번호 *')}</span><input aria-label={tr('프로젝트 번호')} autoFocus value={p.code} placeholder={tr('예: MH26')} onChange={(e) => set({ code: e.target.value })} /></label>
            <label className="field">
              <span>{tr('상태')}</span>
              <select aria-label={tr('상태')} value={p.status} onChange={(e) => set({ status: e.target.value as ProjectStatus })}>
                {PROJECT_STATUS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </label>
          </div>
          <label className="field"><span>{tr('프로젝트 이름 *')}</span><input aria-label={tr('프로젝트 이름')} value={p.name} placeholder={tr('예: 메인홀 비디오월 리뉴얼')} onChange={(e) => set({ name: e.target.value })} /></label>
          <div className="field-grid">
            <label className="field"><span>{tr('현장')}</span><input aria-label={tr('현장')} value={p.site} placeholder={tr('예: 메인홀')} onChange={(e) => set({ site: e.target.value })} /></label>
            <label className="field"><span>{tr('발주처')}</span><input aria-label={tr('발주처')} value={p.client ?? ''} onChange={(e) => set({ client: e.target.value })} /></label>
          </div>
          <div className="field-grid field-grid--3">
            <label className="field"><span>{tr('시작')}</span><input type="date" value={p.startDate ?? ''} onChange={(e) => set({ startDate: e.target.value })} /></label>
            <label className="field"><span>{tr('목표')}</span><input type="date" value={p.dueDate ?? ''} onChange={(e) => set({ dueDate: e.target.value })} /></label>
            <label className="field"><span>{tr('준공')}</span><input type="date" value={p.doneDate ?? ''} onChange={(e) => set({ doneDate: e.target.value })} /></label>
          </div>
          <div className="field-grid">
            <label className="field"><span>{tr('담당자')}</span><input value={p.manager ?? ''} onChange={(e) => set({ manager: e.target.value })} /></label>
            <label className="field"><span>{tr('참여자 (쉼표로)')}</span><input value={(p.members ?? []).join(', ')} onChange={(e) => set({ members: e.target.value.split(',') })} /></label>
          </div>

          <h3 className="sub">{tr('새 도면 표제란 기본값')}</h3>
          <div className="field-grid field-grid--3">
            <label className="field"><span>{tr('작성')}</span><input aria-label={tr('기본 작성자')} value={p.titleDefaults?.author ?? ''} onChange={(e) => setTd({ author: e.target.value })} /></label>
            <label className="field"><span>{tr('검토')}</span><input value={p.titleDefaults?.checked ?? ''} onChange={(e) => setTd({ checked: e.target.value })} /></label>
            <label className="field"><span>{tr('승인')}</span><input value={p.titleDefaults?.approved ?? ''} onChange={(e) => setTd({ approved: e.target.value })} /></label>
          </div>
          <label className="field">
            <span>{tr('PDF 용지')}</span>
            <select value={p.titleDefaults?.paper ?? ''} onChange={(e) => setTd({ paper: (e.target.value || undefined) as Paper | undefined })}>
              <option value="">{tr('환경설정 기본값')}</option>
              <option value="A3">{tr('A3 가로')}</option>
              <option value="A4">{tr('A4 가로')}</option>
            </select>
          </label>

          <h3 className="sub">{tr('도면번호 규칙')}</h3>
          <label className="field">
            <span>{tr('형식 — {0} 프로젝트 번호 · {1} 분야 · {2} 일련번호 3자리', { 0: '{code}', 1: '{disc}', 2: '{seq:3}' })}</span>
            <input aria-label={tr('도면번호 형식')} className="mono" value={p.numbering!.pattern} onChange={(e) => setP((x) => ({ ...x, numbering: { ...x.numbering!, pattern: e.target.value } }))} />
          </label>
          <p className="hint">{tr('예:')}{' '}<b className="mono">{example}</b></p>
          <table className="proj-dlg__discs">
            <thead><tr><th>{tr('분야 키')}</th><th>{tr('이름')}</th><th /></tr></thead>
            <tbody>
              {discs.map((d, i) => (
                <tr key={i}>
                  <td><input className="mono" value={d.key} onChange={(e) => setDiscs(discs.map((x, j) => (j === i ? { ...x, key: e.target.value } : x)))} /></td>
                  <td><input value={d.label} onChange={(e) => setDiscs(discs.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} /></td>
                  <td><button className="icon-btn" title={tr('빼기')} onClick={() => setDiscs(discs.filter((_, j) => j !== i))}>×</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <button className="btn btn--sm" onClick={() => setDiscs([...discs, { key: '', label: '' }])}>{tr('+ 분야')}</button>

          <label className="field"><span>{tr('메모')}</span><textarea rows={2} value={p.note ?? ''} onChange={(e) => set({ note: e.target.value })} /></label>
          {error && <p className="lib__error" role="alert">{error}</p>}
        </div>
        <footer className="pe__foot">
          {onDelete && <button className="btn btn--sm btn--danger-outline" onClick={onDelete}>{tr('프로젝트 지우기')}</button>}
          <span style={{ flex: 1 }} />
          <button className="btn btn--sm" onClick={onClose}>{tr('취소')}</button>
          <button className="btn btn--sm btn--primary" disabled={busy} onClick={submit}>{tr('저장')}</button>
        </footer>
      </div>
    </div>
  );
}
