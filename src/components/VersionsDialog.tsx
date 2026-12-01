/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { parseDoc } from '../lib/doc';
import { diffDocs, diffSummary, type DocDiff } from '../lib/diff';
import type { LibVersion, LibraryApi } from '../lib/fileio';
import type { DiagramDoc } from '../types';
import { fmtBytes, fmtDate } from './LibraryDialog';
import { useModalKeys } from './useModalKeys';
import { tr } from '../i18n';

interface Props {
  api: LibraryApi;
  docId?: string;
  title: string;
  /** 지금 화면의 도면 */
  current: () => DiagramDoc;
  currentVer: number | null;
  dirty: boolean;
  focusComment?: boolean;
  onSave: (comment: string) => Promise<boolean>;
  onRestore: (ver: number, doc: DiagramDoc) => void;
  onClose: () => void;
  /** 리비전 기록 창 열기 */
  onRevisions?: () => void;
}

function DiffView({ d, title }: { d: DocDiff; title: string }) {
  if (d.empty) return <p className="muted">{tr('{0}: 바뀐 것 없음', { 0: title })}</p>;
  const group = (name: string, x: DocDiff['devices']) =>
    x.added.length + x.removed.length + x.changed.length > 0 && (
      <div className="ver__group">
        <b>{name}</b>
        <ul>
          {x.added.map((c) => <li key={`a${c.id}`} className="add">+ {c.label}</li>)}
          {x.removed.map((c) => <li key={`r${c.id}`} className="del">− {c.label}</li>)}
          {x.changed.slice(0, 40).map((c) => <li key={`c${c.id}`} className="chg">~ {c.label} <small>({c.fields.join(', ')})</small></li>)}
          {x.changed.length > 40 && <li className="muted">{tr('… 외 {0}개', { 0: x.changed.length - 40 })}</li>}
        </ul>
      </div>
    );
  return (
    <div className="ver__diff">
      <h4>{title}</h4>
      {d.doc.length > 0 && <ul>{d.doc.map((t) => <li key={t}>{t}</li>)}</ul>}
      {group(tr('장비'), d.devices)}
      {group(tr('케이블'), d.cables)}
      {(d.pages.added.length > 0 || d.pages.removed.length > 0 || d.pages.renamed.length > 0) && (
        <div className="ver__group">
          <b>{tr('페이지')}</b>
          <ul>
            {d.pages.added.map((p) => <li key={`pa${p}`} className="add">+ {p}</li>)}
            {d.pages.removed.map((p) => <li key={`pr${p}`} className="del">− {p}</li>)}
            {d.pages.renamed.map((p) => <li key={`pn${p}`} className="chg">~ {p}</li>)}
          </ul>
        </div>
      )}
      {(d.zones > 0 || d.racks > 0 || d.notes > 0 || d.scenes > 0) && <p className="muted">{[d.zones && tr('구역 변경'), d.notes && tr('주석 변경 {0}', { 0: d.notes }), d.racks && tr('랙 변경'), d.scenes && tr('3D 설치도 변경')].filter(Boolean).join(' · ')}</p>}
    </div>
  );
}

/** 버전 기록: 저장할 때마다 쌓인 버전 목록, 비교, 되돌리기 */
export default function VersionsDialog({ api, docId, title, current, currentVer, dirty, focusComment, onSave, onRestore, onClose, onRevisions }: Props) {
  const [list, setList] = useState<LibVersion[] | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [selDoc, setSelDoc] = useState<{ ver: number; doc: DiagramDoc; prev: DiagramDoc | null } | null>(null);
  const [comment, setComment] = useState('');
  const [editing, setEditing] = useState<{ ver: number; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const root = useModalKeys(onClose);
  const commentRef = useRef<HTMLTextAreaElement>(null);

  const reload = useCallback(async () => {
    if (!docId) return setList([]);
    try {
      setList(await api.versions(docId));
    } catch (err) {
      alert((err as Error).message);
      setList([]);
    }
  }, [api, docId]);
  useEffect(() => {
    reload();
  }, [reload]);
  useEffect(() => {
    if (focusComment) commentRef.current?.focus();
  }, [focusComment]);

  // 고른 버전과 그 앞 버전 불러오기
  useEffect(() => {
    if (!docId || sel == null) return setSelDoc(null);
    let alive = true;
    (async () => {
      const cur = await api.get(docId, sel);
      const prev = sel > 1 ? await api.get(docId, sel - 1).catch(() => null) : null;
      if (alive) setSelDoc({ ver: sel, doc: parseDoc(cur.content), prev: prev ? parseDoc(prev.content) : null });
    })().catch((err) => alert((err as Error).message));
    return () => {
      alive = false;
    };
  }, [api, docId, sel]);

  const save = async () => {
    setBusy(true);
    const ok = await onSave(comment.trim());
    setBusy(false);
    if (ok) {
      setComment('');
      reload();
    }
  };

  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal ver" role="dialog" aria-modal="true" aria-label={tr('버전 기록')} ref={root} onKeyDown={(e) => e.stopPropagation()}>
        <header className="lib__head">
          <h2>{tr('버전 기록 · {0}', { 0: title })}</h2>
          {currentVer != null && <span className="muted">{tr('지금 열린 버전 v{0}{1}', { 0: currentVer, 1: dirty ? tr(' + 저장 안 한 변경') : '' })}</span>}
          {onRevisions && <button className="btn btn--sm" onClick={onRevisions} title={tr('리비전 발행·기록 (PDF 표제란)')}>{tr('리비전 기록')}</button>}
          <button className="icon-btn" onClick={onClose} aria-label={tr('닫기')}>×</button>
        </header>

        <section className="ver__save">
          <textarea
            ref={commentRef}
            rows={2}
            value={comment}
            placeholder={tr('이번 버전 메모 (예: 2층 비디오월 HDMI 배선 변경, 현장 확인 반영). 비워 두면 바뀐 내용을 자동으로 적습니다.')}
            onChange={(e) => setComment(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.ctrlKey || e.metaKey) && save()}
          />
          <button className="btn btn--primary" disabled={busy} onClick={save} title="Ctrl+Enter">
            {dirty || !docId ? tr('새 버전으로 저장') : tr('메모와 함께 저장')}
          </button>
        </section>

        <div className="ver__body">
          <div className="ver__list">
            {list === null && <p className="muted">{tr('불러오는 중…')}</p>}
            {list && list.length === 0 && <p className="muted">{tr('아직 보관함에 저장한 버전이 없습니다.')}</p>}
            {list?.map((v) => (
              <div key={v.ver} className={`ver__item ${sel === v.ver ? 'is-sel' : ''} ${v.ver === currentVer ? 'is-current' : ''}`} onClick={() => setSel(v.ver)}>
                <div className="ver__line">
                  <b>v{v.ver}</b>
                  {v.revision && <span className="chip">Rev {v.revision}</span>}
                  {v.comment.startsWith(`Rev ${v.revision} 발행`) && <span className="chip chip--on" title={tr('이 버전에서 리비전을 발행했습니다')}>{tr('발행')}</span>}
                  {v.ver === currentVer && <span className="chip chip--on">{tr('열린 버전')}</span>}
                  <span className="muted">{fmtDate(v.createdAt)}</span>
                  <span className="muted">{v.author}</span>
                </div>
                {editing?.ver === v.ver ? (
                  <input
                    autoFocus
                    value={editing.text}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setEditing({ ver: v.ver, text: e.target.value })}
                    onBlur={async () => {
                      await api.setComment(docId!, v.ver, editing.text);
                      setEditing(null);
                      reload();
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                  />
                ) : (
                  <div className="ver__comment" onDoubleClick={() => setEditing({ ver: v.ver, text: v.comment })} title={tr('더블클릭: 메모 고치기')}>
                    {v.comment || <span className="muted">{tr('메모 없음')}</span>}
                  </div>
                )}
                <div className="muted ver__meta">{tr('장비 {0} · 케이블 {1} · {2}', { 0: v.nodeCount, 1: v.edgeCount, 2: fmtBytes(v.bytes) })}</div>
              </div>
            ))}
          </div>

          <div className="ver__detail">
            {!selDoc && <p className="muted">{tr('왼쪽에서 버전을 고르면 바뀐 내용을 보여 줍니다.')}</p>}
            {selDoc && (
              <>
                <div className="ver__actions">
                  <button
                    className="btn btn--sm"
                    onClick={() =>
                      (!dirty || confirm(tr('저장하지 않은 변경이 있습니다. 그래도 이 버전으로 되돌릴까요?'))) && onRestore(selDoc.ver, selDoc.doc)
                    }
                    title={tr('이 버전 내용을 화면에 불러옵니다. 저장하면 새 버전으로 쌓이고 기존 버전은 그대로 남습니다.')}
                  >{tr('v{0}으로 되돌리기', { 0: selDoc.ver })}</button>
                </div>
                <DiffView d={selDoc.prev ? diffDocs(selDoc.prev, selDoc.doc) : diffDocs({ ...selDoc.doc, nodes: [], edges: [], pages: [], zones: [], notes: [], racks: [], scenes: [] }, selDoc.doc)} title={tr('v{0}에서 바뀐 점{1}', { 0: selDoc.ver, 1: selDoc.prev ? tr(' (v{0} 대비)', { 0: selDoc.ver - 1 }) : tr(' (처음 저장)') })} />
                <DiffView d={diffDocs(selDoc.doc, current())} title={tr('v{0} → 지금 화면', { 0: selDoc.ver })} />
                <p className="muted ver__sum">{tr('요약: {0}', { 0: diffSummary(diffDocs(selDoc.doc, current())) })}</p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
