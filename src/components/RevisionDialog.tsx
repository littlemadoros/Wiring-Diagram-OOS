/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useEffect, useState } from 'react';
import { proposedRev, revTaken, todayISO } from '../lib/revisions';
import type { RevisionSuggestion } from '../app/useRevisions';
import type { DiagramMeta, Revision } from '../types';
import { useModalKeys } from './useModalKeys';
import { tr } from '../i18n';

interface Props {
  meta: DiagramMeta;
  /** 보관함이 있는 데스크톱이면 발행할 때 새 버전으로 같이 저장 */
  autoSave: boolean;
  /** 지난 리비전 이후 바뀐 내용 (보관함 버전 비교). base = 무엇과 비교했는지 */
  suggest: () => Promise<RevisionSuggestion>;
  onIssue: (e: Revision) => void;
  onChange: (list: Revision[]) => void;
  onClose: () => void;
  /** 프로젝트 표제란 기본값 (검토·승인), 첫 발행 때 */
  defaults?: { checked?: string; approved?: string };
}

/** 리비전 발행 + 기록 고치기. PDF 표제란 리비전 표에 들어감 */
export default function RevisionDialog({ meta, autoSave, suggest, onIssue, onChange, onClose, defaults }: Props) {
  const root = useModalKeys(onClose);
  const log = meta.revisions ?? [];
  const last = log[log.length - 1];
  const [draft, setDraft] = useState<Revision>(() => ({
    rev: proposedRev(meta),
    date: todayISO(),
    desc: '',
    by: last?.by || meta.author,
    checked: last?.checked ?? defaults?.checked ?? '',
    approved: last?.approved ?? defaults?.approved ?? '',
  }));
  const [base, setBase] = useState<string | null>(null);
  const [issued, setIssued] = useState<Record<string, number>>({});
  /** 기록 표에서 겹치는 기호를 넣으려 한 줄 */
  const [dupRow, setDupRow] = useState<{ i: number; rev: string } | null>(null);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    let alive = true;
    suggest()
      .then((r) => {
        if (!alive) return;
        setBase(r.base);
        setIssued(r.issued ?? {});
        setDraft((d) => (d.desc ? d : { ...d, desc: r.text }));
      })
      .catch(() => alive && setBase(''));
    return () => {
      alive = false;
    };
    // 창을 열 때 한 번
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (patch: Partial<Revision>) => {
    setTouched(true);
    setDraft((d) => ({ ...d, ...patch }));
  };
  const dup = revTaken(log, draft.rev);
  // 보관함에는 발행 버전이 있는데 기록에는 없음 = 발행한 뒤 되돌림(Ctrl+Z)
  const undoneVer = !dup ? issued[draft.rev.trim()] : undefined;
  const canIssue = !!draft.rev.trim() && !dup;
  const issue = () => {
    if (!canIssue) return;
    const e: Revision = { rev: draft.rev.trim(), date: draft.date, desc: draft.desc.trim(), by: draft.by.trim() };
    if (draft.checked?.trim()) e.checked = draft.checked.trim();
    if (draft.approved?.trim()) e.approved = draft.approved.trim();
    onIssue(e);
  };

  // 기록 고치기 (화면은 최근이 위, 저장은 오래된 것부터)
  const edit = (i: number, patch: Partial<Revision>) => onChange(log.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const remove = (i: number) => {
    if (!confirm(tr('Rev {0} 기록을 지울까요? (Ctrl+Z로 되돌릴 수 있습니다)', { 0: log[i].rev }))) return;
    onChange(log.filter((_, k) => k !== i));
  };

  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal rvd" role="dialog" aria-modal="true" aria-label={tr('리비전 기록')} ref={root} onKeyDown={(e) => e.stopPropagation()}>
        <header className="lib__head">
          <h2>{tr('리비전 기록')}</h2>
          <span className="muted">{tr('지금 Rev {0}{1}', { 0: meta.revision || '-', 1: log.length ? tr(' · 기록 {0}개', { 0: log.length }) : tr(' · 아직 발행 기록 없음') })}</span>
          <button className="icon-btn" onClick={onClose} aria-label={tr('닫기')}>×</button>
        </header>

        <section className="rvd__new">
          <h3 className="sub">{tr('새 리비전 발행')}</h3>
          <div className="rvd__grid">
            <label className="field"><span>{tr('리비전')}</span><input value={draft.rev} onChange={(e) => set({ rev: e.target.value })} aria-label={tr('새 리비전')} /></label>
            <label className="field"><span>{tr('날짜')}</span><input type="date" value={draft.date} onChange={(e) => set({ date: e.target.value })} /></label>
            <label className="field"><span>{tr('작성')}</span><input value={draft.by} onChange={(e) => set({ by: e.target.value })} /></label>
            <label className="field"><span>{tr('검토')}</span><input value={draft.checked ?? ''} onChange={(e) => set({ checked: e.target.value })} /></label>
            <label className="field"><span>{tr('승인')}</span><input value={draft.approved ?? ''} onChange={(e) => set({ approved: e.target.value })} /></label>
          </div>
          <label className="field">
            <span>{tr('바뀐 내용{0}', { 0: base === null ? tr(' (지난 리비전과 비교하는 중…)') : base ? tr(' ({0} 바뀐 점으로 채움 · 고쳐 쓰세요)', { 0: base }) : '' })}</span>
            <textarea rows={3} value={draft.desc} onChange={(e) => set({ desc: e.target.value })} placeholder={tr('예: 2번 테이블 리더 교체, 전원판 LAN 2회선 추가')} />
          </label>
          {dup && <p className="warn-text">{tr('Rev {0}은(는) 이미 기록에 있습니다. 다른 기호를 쓰세요.', { 0: draft.rev.trim() })}</p>}
          {undoneVer != null && (
            <p className="muted rvd__note">{tr('보관함 v{0}에 "Rev {1} 발행" 버전이 남아 있습니다 (발행한 뒤 되돌린 것으로 보임). 다시 발행하면 이번 발행이 다음 리비전의 비교 기준이 됩니다.', { 0: undoneVer, 1: draft.rev.trim() })}</p>
          )}
          <div className="rvd__actions">
            <span className="muted">
              {autoSave ? tr('발행하면 지금 리비전이 바뀌고 보관함에 새 버전으로 저장됩니다.') : tr('발행하면 지금 리비전이 바뀝니다. 저장해야 파일에 남습니다.')}
              {touched ? '' : tr(' PDF 표제란 위 리비전 표에 최근 3개가 들어갑니다.')}
            </span>
            <button className="btn btn--primary" disabled={!canIssue} onClick={issue}>{tr('Rev {0} 발행{1}', { 0: draft.rev.trim() || '?', 1: autoSave ? tr('하고 저장') : '' })}
            </button>
          </div>
        </section>

        <section className="rvd__log">
          <h3 className="sub">{tr('발행 기록')}{' '}<small className="muted">{tr('(칸을 눌러 고칠 수 있음 · 최근이 위)')}</small></h3>
          {dupRow && <p className="warn-text">{tr('Rev {0}은(는) 기록에 이미 있어서 바꾸지 않았습니다.', { 0: dupRow.rev })}</p>}
          {log.length === 0 ? (
            <p className="muted">{tr('아직 없습니다. 위에서 첫 리비전을 발행하세요.')}</p>
          ) : (
            <table className="rvd__table">
              <thead><tr><th>REV</th><th>{tr('날짜')}</th><th>{tr('바뀐 내용')}</th><th>{tr('작성')}</th><th>{tr('검토')}</th><th>{tr('승인')}</th><th /></tr></thead>
              <tbody>
                {log
                  .map((r, i) => ({ r, i }))
                  .reverse()
                  .map(({ r, i }) => (
                    <tr key={i} className={i === log.length - 1 ? 'is-cur' : ''}>
                      <td>
                        <input
                          value={r.rev}
                          className={dupRow?.i === i ? 'is-bad' : ''}
                          onChange={(e) => {
                            const v = e.target.value;
                            if (!v.trim()) return;
                            if (revTaken(log, v, i)) return setDupRow({ i, rev: v.trim() });
                            setDupRow(null);
                            edit(i, { rev: v });
                          }}
                          onBlur={() => setDupRow(null)}
                          aria-label={tr('리비전')}
                        />
                      </td>
                      <td><input type="date" value={r.date} onChange={(e) => edit(i, { date: e.target.value })} aria-label={tr('날짜')} /></td>
                      <td><input value={r.desc} onChange={(e) => edit(i, { desc: e.target.value })} aria-label={tr('바뀐 내용')} /></td>
                      <td><input value={r.by} onChange={(e) => edit(i, { by: e.target.value })} aria-label={tr('작성')} /></td>
                      <td><input value={r.checked ?? ''} onChange={(e) => edit(i, { checked: e.target.value })} aria-label={tr('검토')} /></td>
                      <td><input value={r.approved ?? ''} onChange={(e) => edit(i, { approved: e.target.value })} aria-label={tr('승인')} /></td>
                      <td><button className="icon-btn" onClick={() => remove(i)} aria-label={tr('Rev {0} 지우기', { 0: r.rev })} title={tr('지우기')}>×</button></td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </div>
  );
}
