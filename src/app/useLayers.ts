/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 페이지·배경 이미지·구역 상자·주석 다루기
 */
import { pickPanelImage, shrinkImage } from '../lib/panel';
import { openBytes } from '../lib/fileio';
import { NOTE_KINDS } from '../notes/kinds';
import type { Note, NoteKind, PageBackground, Zone } from '../types';
import type { EditorState } from './editorState';
import { tr } from '../i18n';
import { rescaleOnResize } from '../lib/scale';

export type LayersCtx = Pick<EditorState, 'pages' | 'setPages' | 'zones' | 'setZones' | 'notes' | 'setNotes' | 'nodes' | 'setNodes' | 'setEdges' | 'currentPage' | 'setCurrentPage' | 'setZoneSel' | 'setNoteSel' | 'setBgSel' | 'pageNodeIds' | 'canvasRef' | 'screenToFlowPosition' | 'fitView' | 'notify' | 'deselectAll'>;

export function useLayers(c: LayersCtx) {
  const { pages, setPages, zones, setZones, notes, setNotes, nodes, setNodes, setEdges, currentPage, setCurrentPage, setZoneSel, setNoteSel, setBgSel, pageNodeIds, canvasRef, screenToFlowPosition, fitView, notify, deselectAll } = c;
  // ── 페이지 ─────────────────────────────────
  const switchPage = (id: string) => {
    if (id === currentPage) return;
    setNodes((ns) => ns.map((n) => (n.selected ? { ...n, selected: false } : n)));
    setEdges((es) => es.map((e) => (e.selected ? { ...e, selected: false } : e)));
    setCurrentPage(id);
    setTimeout(() => fitView({ padding: 0.08 }), 80);
  };
  const stepPage = (d: number) => {
    const i = pages.findIndex((p) => p.id === currentPage);
    const next = pages.at((i + d + pages.length) % pages.length);
    if (next) switchPage(next.id);
  };
  const addPage = () => {
    const id = `p-${Date.now().toString(36)}`;
    setPages((ps) => [...ps, { id, name: tr('{0}페이지', { 0: ps.length + 1 }) }]);
    switchPage(id);
  };
  const renamePage = (id: string, name: string) => setPages((ps) => ps.map((p) => (p.id === id ? { ...p, name } : p)));

  // ── 구역 상자 ──────────────────────────────
  // ── 페이지 배경 이미지 ──────────────────────
  const setPageBg = (patch: Partial<PageBackground> | null, pid = currentPage) =>
    setPages((ps) =>
      ps.map((p) => {
        if (p.id !== pid) return p;
        if (patch === null) {
          const { bg: _drop, ...rest } = p;
          return rest;
        }
        return p.bg ? { ...p, bg: { ...p.bg, ...rescaleOnResize(p.bg, patch) } } : p;
      }),
    );
  /** 이 페이지 장비(·구역·주석)가 차지하는 범위 */
  const pageBounds = () => {
    const boxes = [
      ...nodes.filter((n) => pageNodeIds.has(n.id)).map((n) => ({ x: n.position.x, y: n.position.y, w: n.measured?.width ?? 200, h: n.measured?.height ?? 120 })),
      ...zones.filter((z) => z.pageId === currentPage).map((z) => ({ x: z.x, y: z.y, w: z.w, h: z.h })),
    ];
    if (!boxes.length) return null;
    const x0 = Math.min(...boxes.map((b) => b.x));
    const y0 = Math.min(...boxes.map((b) => b.y));
    const x1 = Math.max(...boxes.map((b) => b.x + b.w));
    const y1 = Math.max(...boxes.map((b) => b.y + b.h));
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };
  /** 비율 유지하며 범위를 덮도록 (여백 5%) */
  const coverBox = (ratio: number, b: { x: number; y: number; w: number; h: number }) => {
    const m = Math.max(b.w, b.h) * 0.05;
    const bw = b.w + m * 2;
    const bh = b.h + m * 2;
    const w = Math.max(bw, bh * ratio);
    const h = w / ratio;
    return { x: Math.round(b.x - m - (w - bw) / 2), y: Math.round(b.y - m - (h - bh) / 2), w: Math.round(w), h: Math.round(h) };
  };
  const pickBackground = async () => {
    let img: { image: string; w: number; h: number; name?: string; paperMm?: [number, number] } | null;
    try {
      img = await pickBackgroundFile();
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err));
      return;
    }
    if (!img) return;
    const ratio = img.w / img.h;
    const cur = pages.find((p) => p.id === currentPage)?.bg;
    let box: { x: number; y: number; w: number; h: number };
    if (cur) {
      // 바꾸기: 지금 자리·너비 유지, 높이만 새 비율로
      box = { x: cur.x, y: cur.y, w: cur.w, h: Math.round(cur.w / ratio) };
    } else {
      const b = pageBounds();
      if (b) box = coverBox(ratio, b);
      else {
        const r = canvasRef.current?.getBoundingClientRect();
        const tl = r ? screenToFlowPosition({ x: r.left, y: r.top }) : { x: 0, y: 0 };
        const br = r ? screenToFlowPosition({ x: r.right, y: r.bottom }) : { x: 1200, y: 800 };
        box = coverBox(ratio, { x: tl.x + (br.x - tl.x) * 0.1, y: tl.y + (br.y - tl.y) * 0.1, w: (br.x - tl.x) * 0.8, h: (br.y - tl.y) * 0.8 });
      }
    }
    const name = img.name;
    const paperMm = img.paperMm;
    // 그림을 바꾸면 축척은 새로 맞춰야 함 (다른 도면)
    setPages((ps) => ps.map((p) => (p.id === currentPage ? { ...p, bg: { image: img!.image, ...(name ? { name } : {}), ...(paperMm ? { paperMm } : {}), ...box, opacity: cur?.opacity ?? 0.6, gray: cur?.gray, locked: false } } : p)));
    deselectAll();
    setNoteSel(null);
    setZoneSel(null);
    setBgSel(true);
    notify(cur ? tr('배경 이미지를 바꿨습니다') : tr('배경 이미지를 넣었습니다. 끌어 옮기고 모서리로 크기를 맞춘 뒤 "배경 ▾ → 잠금"을 켜세요'));
  };
  /** 그림 또는 PDF (여러 쪽이면 쪽 고르기) */
  const pickBackgroundFile = async () => {
    const f = await openBytes(tr('배경 열기 (평면도 PDF·그림·현장 사진)'), 'image/*,application/pdf,.pdf', [
      { name: tr('도면·그림 (PDF, PNG, JPG)'), extensions: ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'] },
    ]);
    if (!f) return null;
    const name = f.name.split(/[\\/]/).pop() ?? f.name;
    if (!/\.pdf$/i.test(name)) {
      const ext = name.split('.').pop()?.toLowerCase() ?? 'png';
      const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : `image/${ext}`;
      return { ...(await shrinkImage(new Blob([f.bytes as BlobPart], { type: mime }), 4000)), name };
    }
    notify(tr('PDF를 여는 중…'));
    const { openPdf, renderPdfPage } = await import('../lib/pdfBg');
    let doc;
    try {
      doc = await openPdf(f.bytes);
    } catch (err) {
      throw new Error(tr('PDF를 열 수 없습니다: {0}', { 0: (err as Error).message }));
    }
    let pageNo = 1;
    if (doc.numPages > 1) {
      const { askPdfPage } = await import('../background/PdfPageDialog');
      const n = await askPdfPage(doc, name);
      if (!n) return null;
      pageNo = n;
    }
    const r = await renderPdfPage(doc, pageNo, 4000);
    doc.destroy();
    return { image: r.image, w: r.w, h: r.h, paperMm: r.paperMm, name: doc.numPages > 1 ? `${name} (${tr('{0}쪽', { 0: pageNo })})` : name };
  };
  const fitBackground = () => {
    const bg = pages.find((p) => p.id === currentPage)?.bg;
    const b = pageBounds();
    if (!bg) return;
    if (!b) return notify(tr('이 페이지에 장비가 없어 맞출 범위가 없습니다'));
    setPageBg(coverBox(bg.w / bg.h, b));
  };
  const actualBackground = () => {
    const bg = pages.find((p) => p.id === currentPage)?.bg;
    if (!bg) return;
    const i = new Image();
    i.onload = () => setPageBg({ w: i.naturalWidth, h: i.naturalHeight });
    i.src = bg.image;
  };

  const addZone = () => {
    const box = canvasRef.current?.getBoundingClientRect();
    const c = box ? screenToFlowPosition({ x: box.left + box.width / 2, y: box.top + box.height / 2 }) : { x: 0, y: 0 };
    const id = `z-${Date.now().toString(36)}`;
    setZones((zs) => [...zs, { id, pageId: currentPage, label: tr('새 구역'), x: Math.round(c.x - 210), y: Math.round(c.y - 150), w: 420, h: 300, color: '#0f766e' }]);
    deselectAll();
    setNoteSel(null);
    setZoneSel(id);
  };
  const updateZone = (id: string, patch: Partial<Zone>) => setZones((zs) => zs.map((z) => (z.id === id ? { ...z, ...patch } : z)));
  const deleteZone = (id: string) => {
    setZones((zs) => zs.filter((z) => z.id !== id));
    setZoneSel(null);
  };
  // ── 주석 (표시층) ──────────────────────────
  const addNote = async (kind: NoteKind, symbol?: string) => {
    const def = NOTE_KINDS.find((k) => k.kind === kind);
    if (!def) return;
    const base = def.make();
    if (symbol) base.symbol = symbol;
    if (kind === 'image') {
      try {
        const img = await pickPanelImage(tr('주석 그림 열기'));
        if (!img) return;
        base.image = img.image;
        const w = Math.min(320, img.w);
        base.w = w;
        base.h = Math.max(24, Math.round((w * img.h) / Math.max(1, img.w)));
      } catch (err) {
        notify(err instanceof Error ? err.message : String(err));
        return;
      }
    }
    const box = canvasRef.current?.getBoundingClientRect();
    const c = box ? screenToFlowPosition({ x: box.left + box.width / 2, y: box.top + box.height / 2 }) : { x: 0, y: 0 };
    const id = `n-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    // 같은 자리에 겹치지 않게 조금씩 비켜 놓음
    let x = Math.round((c.x - base.w / 2) / 10) * 10;
    let y = Math.round((c.y - base.h / 2) / 10) * 10;
    while (notes.some((n) => n.pageId === currentPage && Math.abs(n.x - x) < 10 && Math.abs(n.y - y) < 10)) {
      x += 30;
      y += 30;
    }
    setNotes((ns) => [...ns, { id, pageId: currentPage, x, y, ...base }]);
    deselectAll();
    setZoneSel(null);
    setNoteSel(id);
  };
  const updateNote = (id: string, patch: Partial<Note>) => setNotes((ns) => ns.map((n) => (n.id === id ? { ...n, ...patch } : n)));
  const deleteNote = (id: string) => {
    setNotes((ns) => ns.filter((n) => n.id !== id));
    setNoteSel(null);
  };
  const duplicateNote = (id: string) => {
    const src = notes.find((n) => n.id === id);
    if (!src) return;
    const nid = `n-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    setNotes((ns) => [...ns, { ...src, id: nid, x: src.x + 20, y: src.y + 20 }]);
    setNoteSel(nid);
  };

  const deletePage = (id: string) => {
    if (pages.length < 2) return;
    const pg = pages.find((p) => p.id === id);
    const ids = new Set(nodes.filter((n) => n.data.pageId === id).map((n) => n.id));
    if (!pg || !confirm(tr('\'{0}\' 페이지를 삭제할까요?{1}', { 0: pg.name, 1: ids.size ? tr('\n이 페이지의 장비 {0}대와 연결된 케이블도 함께 삭제됩니다.', { 0: ids.size }) : '' }))) return;
    const rest = pages.filter((p) => p.id !== id);
    setPages(rest);
    setZones((zs) => zs.filter((z) => z.pageId !== id));
    setNotes((ns) => ns.filter((n) => n.pageId !== id));
    setNodes((ns) => ns.filter((n) => !ids.has(n.id)));
    setEdges((es) => es.filter((e) => !ids.has(e.source) && !ids.has(e.target)));
    setCurrentPage(rest[0].id);
    setTimeout(() => fitView({ padding: 0.08 }), 80);
  };
  /** 선택한 장비를 다른 페이지로 (케이블은 유지 → 연결 기호로 표시) */
  const moveToPage = (pageId: string) => {
    const ids = new Set(nodes.filter((n) => n.selected).map((n) => n.id));
    if (!ids.size || pageId === currentPage) return;
    setNodes((ns) => ns.map((n) => (ids.has(n.id) ? { ...n, selected: false, data: { ...n.data, pageId } } : n)));
    notify(tr('장비 {0}대를 \'{1}\' 페이지로 옮겼습니다', { 0: ids.size, 1: pages.find((p) => p.id === pageId)?.name }));
  };
  return { switchPage, stepPage, addPage, renamePage, setPageBg, pickBackground, fitBackground, actualBackground, addZone, updateZone, deleteZone, addNote, updateNote, deleteNote, duplicateNote, deletePage, moveToPage };
}
