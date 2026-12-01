/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 리비전 발행·기록 (PDF 표제란 리비전 표)
 * - 바뀐 내용 제안: 지난 리비전을 발행한 보관함 버전과 지금 도면 비교
 * - 데스크톱은 발행과 함께 보관함에 "Rev B 발행 — …" 메모로 새 버전 저장
 */
import { useEffect, useState } from 'react';
import { diffDocs, diffSummary } from '../lib/diff';
import { parseDoc } from '../lib/doc';
import { desktop } from '../lib/fileio';
import { baseVersionOf, issueComment, issuedVersions, issueRevision, setRevisions } from '../lib/revisions';
import type { DiagramDoc, Revision } from '../types';
import type { EditorState } from './editorState';
import { tr } from '../i18n';

export interface RevisionSuggestion {
  /** 바뀐 내용 제안 */
  text: string;
  /** 무엇과 비교했는지 (예: "Rev A(보관함 v3) 이후") */
  base: string;
  /** 보관함에 발행 메모가 남은 리비전 → 버전 (되돌린 발행을 알아보는 데 씀) */
  issued: Record<string, number>;
}

export type RevisionsCtx = Pick<EditorState, 'meta' | 'setMeta' | 'setDialog' | 'notify' | 'fullJson'>;

export function useRevisions(c: RevisionsCtx, save: (asFile?: boolean, comment?: string) => Promise<boolean>) {
  const { meta, setMeta, setDialog, notify, fullJson } = c;

  const suggest = async (): Promise<RevisionSuggestion> => {
    const log = meta.revisions ?? [];
    const prev = log[log.length - 1]?.rev;
    const versions = desktop && meta.docId ? await desktop.library.versions(meta.docId) : [];
    const issued = issuedVersions(versions);
    if (!prev) return { text: tr('최초 발행'), base: '', issued };
    const ver = baseVersionOf(versions, prev);
    if (ver == null || !meta.docId || !desktop) return { text: '', base: '', issued };
    const old = parseDoc((await desktop.library.get(meta.docId, ver)).content);
    const s = diffSummary(diffDocs(old, JSON.parse(fullJson()) as DiagramDoc));
    return { text: s === '변경 없음' ? '' : s, base: tr('Rev {0}(보관함 v{1}) 이후', { 0: prev, 1: ver }), issued };
  };

  // 발행 후 저장은 바뀐 리비전이 화면 상태에 들어간 다음 차례에 (데스크톱만)
  const [pendingSave, setPendingSave] = useState<string | null>(null);
  useEffect(() => {
    if (pendingSave == null) return;
    setPendingSave(null);
    void save(false, pendingSave);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingSave]);

  const issue = (e: Revision) => {
    setMeta((m) => issueRevision(m, e));
    setDialog(null);
    if (desktop) setPendingSave(issueComment(e));
    else notify(tr('Rev {0}을(를) 발행했습니다. 저장하면 파일에 남습니다', { 0: e.rev }));
  };

  const change = (list: Revision[]) => setMeta((m) => setRevisions(m, list));
  const open = () => setDialog({ kind: 'revisions' });

  return { suggest, issue, change, open };
}
