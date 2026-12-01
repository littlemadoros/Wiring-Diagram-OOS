/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 내보내기: PNG·SVG(현재 페이지), PDF(모든 페이지 + 목록), CSV(보고 있는 목록)
 */
import { getNodesBounds } from '@xyflow/react';
import { toPng } from 'html-to-image';
import { buildPrintHtml, footerTemplate, printInBrowser } from '../lib/pdf';
import { buildSvg } from '../lib/svg';
import { scaleShapes, writeDxf } from '../lib/dxf';
import { svgToShapes } from '../lib/dxfSvg';
import { baseName, desktop, safeFileName, saveCsv, savePng, saveSvg, saveDxf } from '../lib/fileio';
import { cableRows, deviceRows, devicesToCsv, elecToCsv, pinmapToCsv, rowsToCsv, terminalsToCsv } from '../lib/graph';
import { levelLabel, verdictLabel } from '../lib/electrical';
import { patchRows } from '../lib/patch';
import { devicesIn, heightOf } from '../lib/racks';
import { nextFrame, wait } from './util';
import type { EditorState } from './editorState';
import { tr } from '../i18n';

export type ExportsCtx = Pick<EditorState, 'title' | 'meta' | 'pages' | 'racks' | 'notes' | 'nodes' | 'edges' | 'currentPage' | 'setCurrentPage' | 'view' | 'setView' | 'setZoneSel' | 'setNoteSel' | 'setBgSel' | 'reportTab' | 'pageCounts' | 'elec' | 'pinmap' | 'terms' | 'getNodes' | 'getViewport' | 'notify' | 'deselectAll'>;

export function useExports(c: ExportsCtx) {
  const { title, meta, pages, racks, notes, nodes, edges, currentPage, setCurrentPage, view, setView, setZoneSel, setNoteSel, setBgSel, reportTab, pageCounts, elec, pinmap, terms, getNodes, getViewport, notify, deselectAll } = c;
  /** 현재 페이지를 그림으로 캡처 (선택·강조 표시 없이). 화면에 실제 그려진 노드 기준 */
  const capture = async (maxRatio: number) => {
    deselectAll();
    setBgSel(false);
    setZoneSel(null);
    setNoteSel(null);
    document.body.classList.add('exporting');
    try {
      return await captureNow(maxRatio);
    } finally {
      document.body.classList.remove('exporting');
    }
  };
  const captureNow = async (maxRatio: number) => {
    await nextFrame();
    const el = document.querySelector<HTMLElement>('.react-flow__viewport');
    const live = getNodes();
    if (!el || live.length === 0) return null;
    const b = getNodesBounds(live);
    const pad = 40;
    const width = Math.ceil(b.width + pad * 2);
    const height = Math.ceil(b.height + pad * 2);
    const pixelRatio = Math.max(1, Math.min(maxRatio, 8000 / width, 8000 / height));
    return toPng(el, {
      backgroundColor: '#ffffff',
      width,
      height,
      pixelRatio,
      style: { width: `${width}px`, height: `${height}px`, transform: `translate(${pad - b.x}px, ${pad - b.y}px) scale(1)` },
    });
  };

  const pageTitle = () => (pages.length > 1 ? `${title}-${pages.find((p) => p.id === currentPage)?.name ?? ''}` : title);

  const exportPng = async () => {
    const dataUrl = await capture(2);
    if (dataUrl) await savePng(pageTitle(), dataUrl);
  };

  const exportSvg = async () => {
    deselectAll();
    setBgSel(false);
    setZoneSel(null);
    setNoteSel(null);
    document.body.classList.add('exporting');
    try {
      await exportSvgNow();
    } finally {
      document.body.classList.remove('exporting');
    }
  };
  /** DXF (AutoCAD): 화면 도면을 SVG로 옮긴 것을 선·원·글자로 (지금 페이지) */
  const exportDxf = async () => {
    deselectAll();
    setBgSel(false);
    setZoneSel(null);
    setNoteSel(null);
    document.body.classList.add('exporting');
    try {
      await nextFrame();
      const root = document.querySelector<HTMLElement>('.react-flow');
      const live = getNodes();
      if (!root || live.length === 0) return notify(tr('이 페이지에 장비가 없습니다'));
      const b = getNodesBounds(live);
      const svg = buildSvg(root, { x: b.x, y: b.y, w: b.width, h: b.height }, getViewport().zoom);
      const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
      const { shapes, images } = svgToShapes(doc.documentElement);
      // 배경에 축척이 있으면 mm 실척으로
      const mm = pages.find((p) => p.id === currentPage)?.bg?.mmPerUnit;
      const dxf = mm ? writeDxf(scaleShapes(shapes, mm), { dashLen: 6 * mm }) : writeDxf(shapes);
      const saved = await saveDxf(pageTitle(), dxf);
      if (saved) notify(tr('DXF를 저장했습니다: {0}', { 0: baseName(saved) }) + (mm ? tr(' · mm 실척') : '') + (images ? tr(' (사진 {0}개는 DXF에 들어가지 않습니다)', { 0: images }) : ''));
    } catch (err) {
      alert(tr('DXF 내보내기 실패: {0}', { 0: (err as Error).message }));
    } finally {
      document.body.classList.remove('exporting');
    }
  };
  const exportSvgNow = async () => {
    await nextFrame();
    const root = document.querySelector<HTMLElement>('.react-flow');
    const live = getNodes();
    if (!root || live.length === 0) return notify(tr('이 페이지에 장비가 없습니다'));
    try {
      const b = getNodesBounds(live);
      const svg = buildSvg(root, { x: b.x, y: b.y, w: b.width, h: b.height }, getViewport().zoom);
      const saved = await saveSvg(pageTitle(), svg);
      if (saved) notify(tr('SVG를 저장했습니다: {0}', { 0: baseName(saved) }));
    } catch (err) {
      alert(tr('SVG 내보내기 실패: {0}', { 0: (err as Error).message }));
    }
  };

  const exportPdf = async () => {
    if (nodes.length === 0) return notify(tr('도면에 장비가 없습니다'));
    const original = currentPage;
    const prevView = view;
    try {
      setView('diagram');
      // 페이지마다 화면에 그린 뒤 캡처
      const sheets: { name: string; dataUrl: string | null }[] = [];
      for (const pg of pages) {
        setCurrentPage(pg.id);
        await wait(350);
        sheets.push({ name: pg.name, dataUrl: pageCounts[pg.id] || notes.some((n) => n.pageId === pg.id) ? await capture(3) : null });
      }
      setCurrentPage(original);
      setView(prevView);
      const rackPrint = racks.map((rack) => ({
        rack,
        items: devicesIn(rack.id, nodes).map((n) => ({ name: n.data.name, model: n.data.model, uStart: n.data.rackU!, h: heightOf(n) })),
      }));
      const html = buildPrintHtml({
        title,
        meta,
        sheets,
        rows: cableRows(nodes, edges, pages),
        patches: patchRows(nodes, edges),
        devices: deviceRows(nodes, racks, pages),
        racks: rackPrint,
        elec,
        pinmap,
        terms,
      });
      if (desktop) {
        const saved = await desktop.exportPdf(html, `${safeFileName(title)}.pdf`, meta.paper, footerTemplate(title, meta));
        if (saved) notify(tr('PDF를 저장했습니다: {0}', { 0: baseName(saved) }));
      } else {
        printInBrowser(html);
      }
    } catch (err) {
      setCurrentPage(original);
      alert(tr('PDF 출력 실패: {0}', { 0: (err as Error).message }));
    }
  };

  const exportCsv = () =>
    reportTab === 'devices'
      ? saveCsv(title, devicesToCsv(deviceRows(nodes, racks, pages)), tr('장비목록'))
      : reportTab === 'elec'
        ? saveCsv(title, elecToCsv(elec, levelLabel, verdictLabel), tr('전원점검'))
        : reportTab === 'terms'
          ? saveCsv(title, terminalsToCsv(terms), tr('단자도'))
          : reportTab === 'pins'
          ? saveCsv(title, pinmapToCsv(pinmap.pins, pinmap.wires), tr('핀맵결선'))
          : saveCsv(title, rowsToCsv(cableRows(nodes, edges, pages)));
  return { exportPng, exportSvg, exportDxf, exportPdf, exportCsv };
}
