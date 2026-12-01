/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 문서 열기·저장: 파일(.wdg), 도면 보관함(데스크톱), 새 도면·샘플
 */
import { diffDocs, diffSummary } from '../lib/diff';
import { emptyDoc, parseDoc, parseLean, serializeLeanDoc } from '../lib/doc';
import { baseName, confirmDiscard, desktop, openDiagramFile, saveDiagramFile, type OpenedFile } from '../lib/fileio';
import { sampleDiagram } from '../sample';
import type { DiagramDoc } from '../types';
import type { EditorState } from './editorState';
import { tr } from '../i18n';

export type DocFileCtx = Pick<EditorState, 'title' | 'setTitle' | 'meta' | 'setMeta' | 'setPages' | 'setRacks' | 'setZones' | 'setNotes' | 'setScenes' | 'setNodes' | 'setEdges' | 'setDocSpecs' | 'setCurrentPage' | 'setZoneSel' | 'setNoteSel' | 'setDialog' | 'filePath' | 'setFilePath' | 'fileName' | 'setFileName' | 'libVer' | 'setLibVer' | 'savedJson' | 'setSavedJson' | 'docJson' | 'dirty' | 'fullJson' | 'restoredFrom' | 'history' | 'settings' | 'fitView' | 'setViewport' | 'notify'>;

export function useDocFile(c: DocFileCtx) {
  const { title, setTitle, meta, setMeta, setPages, setRacks, setZones, setNotes, setScenes, setNodes, setEdges, setDocSpecs, setCurrentPage, setZoneSel, setNoteSel, setDialog, filePath, setFilePath, fileName, setFileName, libVer, setLibVer, savedJson, setSavedJson, docJson, dirty, fullJson, restoredFrom, history, settings, fitView, setViewport, notify } = c;
  // ── 파일 ───────────────────────────────────
  const loadDoc = (doc: DiagramDoc, path: string | null, name: string | null, opts: { libVer?: number | null; dirty?: boolean } = {}) => {
    const json = serializeLeanDoc(doc);
    setLibVer(opts.libVer ?? null);
    restoredFrom.current = null;
    setTitle(doc.title);
    setMeta(doc.meta);
    setRacks(doc.racks);
    setScenes(doc.scenes ?? []);
    if (doc.scenes?.length) setTimeout(() => notify(tr('이 도면의 3D 설치도 {0}개는 Pro판에서 볼 수 있습니다. 저장해도 그대로 남습니다', { 0: doc.scenes.length })), 300);
    setPages(doc.pages);
    setZones(doc.zones);
    setZoneSel(null);
    setNotes(doc.notes ?? []);
    setNoteSel(null);
    setDocSpecs(doc.specs ?? []);
    setCurrentPage(doc.pages[0].id);
    setNodes(doc.nodes);
    setEdges(doc.edges);
    setFilePath(path);
    setFileName(name);
    // 되돌리기로 불러온 버전은 저장해야 새 버전이 되므로 "변경됨"으로 둠
    setSavedJson(opts.dirty ? '' : json);
    history.reset(json);
    // 빈 도면은 맞출 대상이 없어 이전 확대 배율이 남으므로 100%로
    setTimeout(() => (doc.nodes.length ? fitView({ padding: 0.08 }) : setViewport({ x: 0, y: 0, zoom: 1 })), 50);
  };

  const loadFile = (f: OpenedFile) => {
    try {
      loadDoc(parseDoc(f.content), f.path, f.name);
    } catch (err) {
      alert(tr('열기 실패: {0}\n{1}', { 0: f.name, 1: (err as Error).message }));
    }
  };

  /** 마지막 저장 대비 바뀐 내용 한 줄 (버전 메모를 비워 두면 사용) */
  const autoComment = (doc: DiagramDoc) => {
    if (restoredFrom.current != null) return tr('v{0}으로 되돌림', { 0: restoredFrom.current });
    if (!meta.docId) return filePath ? tr('처음 저장 ({0})', { 0: baseName(filePath) }) : tr('처음 저장');
    if (!savedJson) return tr('복구한 작업 저장');
    const s = diffSummary(diffDocs(parseLean(savedJson), doc));
    return s === '변경 없음' ? tr('파일에서 가져옴') : s;
  };

  /** 저장할 내용 (보관함 id가 없으면 새로 붙임) */
  const prepareDoc = () => {
    const doc = JSON.parse(fullJson()) as DiagramDoc;
    if (!doc.meta.docId) doc.meta.docId = crypto.randomUUID();
    return { doc, content: JSON.stringify(doc, null, 2) };
  };

  /**
   * 데스크톱 저장: 도면 보관함(SQLite)에 새 버전으로.
   * 파일(.wdg)과 연결된 도면이면 그 파일도 같은 내용으로 갱신.
   * asFile: 파일 위치를 새로 골라 내보내고 그 파일과 연결
   */
  const saveDesktop = async (asFile: boolean, comment?: string): Promise<boolean> => {
    const { doc, content } = prepareDoc();
    let file = filePath;
    if (asFile || file) {
      const saved = await saveDiagramFile(asFile ? null : file, content, title);
      if (!saved) return false;
      file = saved;
    }
    const r = await desktop!.library.save(content, { comment: comment || autoComment(doc), sourcePath: file });
    if (doc.meta.docId !== meta.docId) setMeta(doc.meta);
    if (file) {
      setFilePath(file);
      setFileName(baseName(file));
    }
    setLibVer(r.ver);
    setSavedJson(serializeLeanDoc(doc));
    restoredFrom.current = null;
    notify(r.created ? tr('보관함에 v{0}(으)로 저장했습니다{1}', { 0: r.ver, 1: file ? tr(' (파일도 갱신)') : '' }) : tr('바뀐 내용이 없어 v{0} 그대로입니다', { 0: r.ver }));
    return true;
  };

  /** 저장. 성공하면 true. asFile: 파일(.wdg)로 내보내기(데스크톱) / 다른 이름으로(브라우저) */
  const save = async (asFile = false, comment?: string): Promise<boolean> => {
    try {
      if (desktop) return await saveDesktop(asFile, comment);
      const saved = await saveDiagramFile(asFile ? null : filePath, fullJson(), title);
      if (!saved) return false;
      setFileName(baseName(saved));
      setSavedJson(docJson);
      return true;
    } catch (err) {
      alert(tr('저장 실패: {0}', { 0: (err as Error).message }));
      return false;
    }
  };

  // ── 도면 보관함 ─────────────────────────────
  const openFromLibrary = async (id: string) => {
    if (!desktop) return;
    if (id === meta.docId && !dirty) return setDialog(null);
    if (!(await guard())) return;
    try {
      const r = await desktop.library.get(id);
      loadDoc(parseDoc(r.content), null, null, { libVer: r.ver });
      setDialog(null);
    } catch (err) {
      alert((err as Error).message);
    }
  };

  const restoreVersion = (ver: number, doc: DiagramDoc) => {
    loadDoc(doc, filePath, fileName, { libVer, dirty: true });
    restoredFrom.current = ver;
    setDialog(null);
    notify(tr('v{0} 내용을 불러왔습니다. 저장하면 새 버전으로 쌓입니다.', { 0: ver }));
  };

  const desktopOnly = () => notify(tr('도면 보관함은 데스크톱 프로그램에서 사용할 수 있습니다'));

  /** 저장하지 않은 변경이 있으면 확인. 계속해도 되면 true */
  const guard = async (): Promise<boolean> => {
    if (!dirty) return true;
    const choice = await confirmDiscard();
    if (choice === 'save') return save();
    return choice === 'discard';
  };

  const newDoc = async (opts?: { skipGuard?: boolean }) => {
    if (!(opts && 'skipGuard' in opts && opts.skipGuard) && !(await guard())) return;
    const d = emptyDoc();
    d.meta = { ...d.meta, author: settings.defaultAuthor, site: settings.defaultSite, paper: settings.defaultPaper };
    loadDoc(d, null, null);
  };
  const openSample = async () => (await guard()) && loadDoc(sampleDiagram(), null, null);
  const openDoc = async () => {
    if (!(await guard())) return;
    const f = await openDiagramFile();
    if (f) loadFile(f);
  };
  return { loadDoc, loadFile, save, openFromLibrary, restoreVersion, desktopOnly, guard, newDoc, openSample, openDoc };
}
