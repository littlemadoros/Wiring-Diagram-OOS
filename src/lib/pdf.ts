/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * PDF(인쇄)용 HTML 생성.
 * 1쪽: 배선도 그림 + 표제란 / 2쪽부터: 케이블 목록 + 합계
 * 데스크톱은 Electron printToPDF, 브라우저는 인쇄 대화상자로 출력합니다.
 */
import { getLang, tr } from '../i18n';
import type { DiagramMeta, Paper, Rack } from '../types';
import { cableTotals, deviceTotals, formatLength, type CableRow, type DeviceRow } from './graph';
import { signalDef } from '../signals';
import type { PatchRow } from './patch';
import { levelLabel, verdictLabel, type ElecReport, type PinRow, type WireRow } from './electrical';
import type { TerminalRow } from './terminals';
import { currentRevision } from './revisions';

/** 용지별 인쇄 영역(mm): 가로 방향, 여백 위·좌·우 10mm, 아래 14mm(쪽 번호) */
const PAGE: Record<Paper, { w: number; h: number }> = {
  A3: { w: 420 - 20, h: 297 - 24 },
  A4: { w: 297 - 20, h: 210 - 24 },
};

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export interface RackPrint {
  rack: Rack;
  items: { name: string; model: string; uStart: number; h: number }[];
}

export interface PrintInput {
  title: string;
  meta: DiagramMeta;
  /** 도면 페이지별 그림 */
  sheets: { name: string; dataUrl: string | null }[];
  rows: CableRow[];
  /** 패치 경로 (있을 때만) */
  patches: PatchRow[];
  devices: DeviceRow[];
  racks: RackPrint[];
  /** 전원·점검 (전원 회로나 점검 결과가 있을 때 쪽 추가) */
  elec?: ElecReport;
  /** 단자도 (단자대가 있을 때 쪽 추가) */
  terms?: TerminalRow[];
  /** 핀맵·결선표 (있을 때 쪽 추가) */
  pinmap?: { pins: PinRow[]; wires: WireRow[] };
}

/** 쪽 번호 꼬리말 (Electron printToPDF 의 footerTemplate) */
export function footerTemplate(title: string, meta: DiagramMeta) {
  const label = esc([title, meta.drawingNo].filter(Boolean).join(' · '));
  return `<div style="width:100%;font-size:8px;color:#475569;padding:0 10mm;display:flex;justify-content:space-between;font-family:'Malgun Gothic','Noto Sans CJK KR',sans-serif"><span>${label}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`;
}

export function buildPrintHtml({ title, meta, sheets, rows, patches, devices, racks, elec, pinmap, terms }: PrintInput) {
  const deviceCount = devices.length;
  const dt = deviceTotals(devices);
  const page = PAGE[meta.paper];
  const tb = 24; // 표제란 높이(mm)
  const totals = cableTotals(rows);
  const date = today();

  // 리비전 표: 표제란 위, 최근 3개 (최근이 위)
  const revs = meta.revisions ?? [];
  const cur = currentRevision(meta);
  const RV_ROWS = 3;
  const rvShown = revs.slice(-RV_ROWS).reverse();
  const rvH = rvShown.length ? (rvShown.length + 1) * 4.6 : 0;
  const revTable = rvShown.length
    ? `<table class="rv">
      <colgroup><col style="width:14mm"><col style="width:22mm"><col><col style="width:22mm"><col style="width:22mm"><col style="width:22mm"></colgroup>
      <tr><th>REV</th><th>${tr('날짜')}</th><th>내용${revs.length > RV_ROWS ? ` <span class="rvmore">${tr('(최근 {0}개 · 전체 {1}개는 리비전 기록 쪽)', { 0: RV_ROWS, 1: revs.length })}</span>` : ''}</th><th>${tr('작성')}</th><th>${tr('검토')}</th><th>${tr('승인')}</th></tr>
      ${rvShown.map((r) => `<tr${r === cur ? ' class="is-cur"' : ''}><td class="mono">${esc(r.rev)}</td><td>${esc(r.date)}</td><td class="rvdesc">${esc(r.desc)}</td><td>${esc(r.by)}</td><td>${esc(r.checked ?? '')}</td><td>${esc(r.approved ?? '')}</td></tr>`).join('')}
    </table>`
    : '';
  const people = cur ? [cur.by, cur.checked, cur.approved].map((x) => esc(x ?? '') || '-').join(' / ') : esc(meta.author) || '&nbsp;';

  const titleBlock = (i: number, sheetName: string) => `
    <table class="tb">
      <tr>
        <th>${tr('도면명')}</th><td class="big" colspan="3">${esc(title)}${sheets.length > 1 ? ` <span class="sheetname">— ${esc(sheetName)}</span>` : ''}</td>
        <th>${tr('도면번호')}</th><td>${esc(meta.drawingNo) || '&nbsp;'}${sheets.length > 1 ? `-${i + 1}` : ''}</td>
        <th>${tr('리비전 / 장')}</th><td>${esc(meta.revision) || '-'} / ${i + 1} of ${sheets.length}</td>
      </tr>
      <tr>
        ${meta.project ? `<th class="tight">${tr('프로젝트·현장')}</th><td class="proj"><span class="mono">${esc(meta.project.code)}</span> ${esc(meta.project.name)}${meta.project.client ? ` <small>(${esc(meta.project.client)})</small>` : ''}${meta.site ? ` · ${esc(meta.site)}` : ''}</td>` : `<th>${tr('현장')}</th><td>${esc(meta.site) || '&nbsp;'}</td>`}
        <th>${tr('장비/케이블')}</th><td>${tr('{0}대 / {1}개', { 0: deviceCount, 1: totals.count })}</td>
        <th${cur ? ' class="tight"' : ''}>${cur ? tr('작성·검토·승인') : tr('작성자')}</th><td>${people}</td>
        <th>${cur ? tr('발행일') : tr('작성일')}</th><td>${cur?.date || date}</td>
      </tr>
    </table>`;

  const summary = totals.bySignal
    .map((t) => `<span class="sum"><b>${esc(t.label)}</b> ${tr('{0}개', { 0: t.count })} · ${formatLength(t.lengthM) || '0m'}${t.unknown ? tr(' (길이 미입력 {0})', { 0: t.unknown }) : ''}</span>`)
    .join('');

  const body = rows
    .map(
      (r) => `<tr>
        <td class="mono">${esc(r.cableNo)}</td><td>${esc(r.signalLabel)}${r.mismatch ? ` <span class="warn">⚠→${esc(signalDef(r.mismatch).label)}</span>` : ''}</td><td>${esc(r.cableType)}</td>
        <td>${esc(r.from)}${r.crossPage ? ` <span class="pg">[${esc(r.fromPage)}]</span>` : ''}</td><td>${esc(r.fromPort)}</td><td>${esc(r.connectorA)}</td>
        <td>${esc(r.to)}${r.crossPage ? ` <span class="pg">[${esc(r.toPage)}]</span>` : ''}</td><td>${esc(r.toPort)}</td><td>${esc(r.connectorB)}</td>
        <td class="num">${r.lengthM == null ? '' : r.lengthM}</td><td>${r.verify ? `<span class="warn">${tr('? 현장 확인')}</span> ` : ''}${esc(r.note)}</td></tr>`,
    )
    .join('');

  return `<!doctype html><html lang="${getLang()}"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
  @page { size: ${meta.paper} landscape; margin: 10mm 10mm 14mm 10mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; }
  body { font-family: 'Malgun Gothic', 'Noto Sans CJK KR', 'Noto Sans KR', sans-serif; color: #0f172a; font-size: 8.5pt; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .sheet { width: ${page.w}mm; height: ${page.h}mm; border: 0.35mm solid #0f172a; display: flex; flex-direction: column; break-after: page; }
  .drawing { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; padding: 6mm; }
  .drawing img { max-width: 100%; max-height: ${page.h - tb - rvH - 14}mm; object-fit: contain; }
  .rv { width: 100%; border-collapse: collapse; table-layout: fixed; border-top: 0.35mm solid #0f172a; font-size: 7.5pt; }
  .rv th, .rv td { border: 0.2mm solid #94a3b8; padding: 0.6mm 2mm; height: 4.6mm; text-align: left; vertical-align: middle; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .rv th { background: #f1f5f9; font-weight: 600; color: #334155; }
  .rv tr.is-cur td { font-weight: 700; }
  .rvmore { font-weight: 400; color: #64748b; }
  table.cables td.rvdesc { white-space: pre-wrap; }
  .tb { width: 100%; height: ${tb}mm; border-collapse: collapse; border-top: 0.35mm solid #0f172a; table-layout: fixed; }
  .tb th, .tb td { border: 0.2mm solid #94a3b8; padding: 1mm 2mm; text-align: left; vertical-align: middle; }
  .tb th { width: 20mm; background: #f1f5f9; font-weight: 600; color: #334155; font-size: 7.5pt; }
  .tb .big { font-size: 12pt; font-weight: 700; }
  .tb th.tight { font-size: 6.5pt; white-space: nowrap; padding: 1mm; }
  .tb td.proj { font-size: 7.5pt; line-height: 1.25; } .tb td.proj small { color: #475569; }
  h2 { font-size: 12pt; margin: 0 0 3mm; display: flex; justify-content: space-between; align-items: baseline; }
  h2 small { font-size: 8.5pt; font-weight: 400; color: #475569; }
  .sums { display: flex; flex-wrap: wrap; gap: 2mm 6mm; margin: 0 0 3mm; }
  .sum { color: #334155; }
  table.cables { width: 100%; border-collapse: collapse; }
  table.cables thead { display: table-header-group; }
  table.cables th { background: #1e293b; color: #fff; font-weight: 600; text-align: left; padding: 1.4mm 2mm; font-size: 8pt; }
  table.cables td { border-bottom: 0.2mm solid #cbd5e1; padding: 1.2mm 2mm; }
  table.cables tr { break-inside: avoid; }
  table.cables tbody tr:nth-child(even) td { background: #f8fafc; }
  .mono { font-family: Consolas, 'D2Coding', monospace; font-weight: 700; }
  .num { text-align: right; }
  .warn { color: #b45309; font-weight: 700; }
  .pg { color: #0f766e; font-size: 7pt; }
  .sheetname { font-size: 10pt; font-weight: 600; color: #334155; }
  .page { break-before: page; }
  .bom { display: flex; flex-wrap: wrap; gap: 1.5mm 5mm; margin: 0 0 3mm; color: #334155; }
  .racks { display: flex; flex-wrap: wrap; gap: 8mm; align-items: flex-start; }
  .rk { width: 62mm; }
  .rk h3 { font-size: 10pt; margin: 0 0 1mm; }
  .rk p { margin: 0 0 2mm; color: #475569; font-size: 7.5pt; }
  .rk__frame { display: flex; border: 0.5mm solid #0f172a; }
  .rk__units { width: 6mm; border-right: 0.2mm solid #94a3b8; }
  .rk__units span { display: flex; align-items: center; justify-content: center; font-size: 5.5pt; color: #64748b; border-bottom: 0.1mm solid #e2e8f0; }
  .rk__body { position: relative; flex: 1; background: #fff; }
  .rk__line { position: absolute; left: 0; right: 0; border-top: 0.1mm solid #e2e8f0; }
  .rk__dev { position: absolute; left: 0.6mm; right: 0.6mm; background: #e2e8f0; border: 0.3mm solid #334155; border-radius: 0.6mm; padding: 0 1.5mm; display: flex; align-items: center; gap: 2mm; overflow: hidden; font-size: 6.5pt; white-space: nowrap; }
  .rk__dev b { font-weight: 700; }
  .rk__dev span { color: #475569; }
  tfoot td { font-weight: 700; border-top: 0.35mm solid #0f172a; padding: 1.6mm 2mm; }
</style></head><body>
  ${sheets
    .map(
      (sh, i) => `<section class="sheet">
    <div class="drawing">${sh.dataUrl ? `<img src="${sh.dataUrl}" alt="">` : `<p>${tr('이 페이지에는 장비가 없습니다.')}</p>`}</div>
    ${revTable}
    ${titleBlock(i, sh.name)}
  </section>`,
    )
    .join('')}
  <section>
    <h2>${tr('케이블 목록')} <small>${esc(title)}${meta.drawingNo ? ` · ${esc(meta.drawingNo)}` : ''}</small></h2>
    <div class="sums"><span class="sum"><b>${tr('합계')}</b> ${tr('{0}개', { 0: totals.count })} · ${formatLength(totals.lengthM) || '0m'}</span>${summary}</div>
    <table class="cables">
      <thead><tr><th>${tr('케이블')}</th><th>${tr('신호')}</th><th>${tr('케이블 종류')}</th><th>${tr('출발 장비')}</th><th>${tr('출발 포트')}</th><th>${tr('커넥터')}</th><th>${tr('도착 장비')}</th><th>${tr('도착 포트')}</th><th>${tr('커넥터')}</th><th>${tr('길이(m)')}</th><th>${tr('비고')}</th></tr></thead>
      <tbody>${body}</tbody>
      <tfoot><tr><td colspan="9">${tr('합계 {0}개', { 0: totals.count })}</td><td class="num">${Math.round(totals.lengthM * 10) / 10}</td><td></td></tr></tfoot>
    </table>
    ${
      patches.length
        ? `<h2 style="margin-top:8mm">${tr('패치 경로')} <small>${tr('{0}개', { 0: patches.length })}</small></h2>
    <table class="cables">
      <thead><tr><th>${tr('케이블')}</th><th>${tr('출발')}</th><th>${tr('경유 (패치)')}</th><th>${tr('도착')}</th><th>${tr('길이 합계(m)')}</th></tr></thead>
      <tbody>${patches
        .map((p) => `<tr><td class="mono">${esc(p.cables)}</td><td>${esc(p.from)}</td><td>${esc(p.via)}</td><td>${esc(p.to)}${p.open ? ` <span class="warn">${tr('(패널에서 끝남)')}</span>` : ''}</td><td class="num">${p.lengthM ?? ''}</td></tr>`)
        .join('')}</tbody>
    </table>`
        : ''
    }
  </section>
  <section class="page">
    <h2>${tr('장비 목록')} <small>${esc(title)}${meta.drawingNo ? ` · ${esc(meta.drawingNo)}` : ''}</small></h2>
    <div class="sums"><span class="sum"><b>${tr('합계')}</b> ${tr('{0}대 · 전원 {1}W', { 0: dt.count, 1: dt.powerW.toLocaleString() })}${dt.powerUnknown ? tr(' (전력 미입력 {0}대)', { 0: dt.powerUnknown }) : ''}</span></div>
    <div class="bom">${dt.bom.map((b) => `<span><b>${esc(b.model || b.name)}</b> ×${b.count}</span>`).join('')}</div>
    <table class="cables">
      <thead><tr><th>${tr('장비명')}</th><th>${tr('모델')}</th><th>${tr('부품번호')}</th><th>${tr('분류')}</th><th>${tr('설치 위치')}</th><th>${tr('랙')}</th><th>${tr('자산번호')}</th><th>${tr('시리얼')}</th><th>IP</th><th>${tr('전력(W)')}</th><th>${tr('포트')}</th></tr></thead>
      <tbody>${devices
        .map((d) => `<tr><td>${esc(d.name)}</td><td class="mono">${esc(d.model)}</td><td class="mono">${esc(d.partNo)}</td><td>${esc(d.category)}</td><td>${esc(d.location)}</td><td>${esc(d.rack)}</td><td class="mono">${esc(d.assetNo)}</td><td>${esc(d.serial)}</td><td class="mono">${esc(d.ip)}</td><td class="num">${d.powerW ?? ''}</td><td class="num">${d.ports}</td></tr>`)
        .join('')}</tbody>
      <tfoot><tr><td colspan="9">${tr('합계 {0}대', { 0: dt.count })}</td><td class="num">${dt.powerW}</td><td></td></tr></tfoot>
    </table>
  </section>
  ${elec && (elec.circuits.length || elec.issues.some((i) => i.level !== 'info') || elec.converters.length) ? elecPage(title, meta, elec) : ''}
  ${terms && terms.length ? termPage(title, meta, terms) : ''}
  ${pinmap && (pinmap.pins.length || pinmap.wires.length) ? pinPage(title, meta, pinmap) : ''}
  ${revs.length > RV_ROWS ? revisionPage(title, meta) : ''}
  ${racks.length ? rackPage(title, meta, racks, page.h) : ''}
</body></html>`;
}

/** 브라우저: 숨은 iframe에 넣고 인쇄 대화상자 (PDF로 저장 선택) */
export function printInBrowser(html: string) {
  const iframe = document.createElement('iframe');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument!;
  doc.open();
  doc.write(html);
  doc.close();
  const img = doc.querySelector('img');
  const go = () => {
    iframe.contentWindow!.focus();
    iframe.contentWindow!.print();
    setTimeout(() => iframe.remove(), 1000);
  };
  if (img && !img.complete) img.onload = go;
  else setTimeout(go, 100);
}

/** 랙 구성도 페이지: 랙마다 U 단위 정면도 */
function rackPage(title: string, meta: DiagramMeta, racks: RackPrint[], pageH: number) {
  const maxU = Math.max(...racks.map((r) => r.rack.heightU));
  const u = Math.min(6, (pageH - 40) / maxU); // 1U 높이(mm)
  const cols = racks
    .map(({ rack, items }) => {
      const units = Array.from({ length: rack.heightU }, (_, i) => rack.heightU - i)
        .map((n) => `<span style="height:${u}mm">${n}</span>`)
        .join('');
      const devs = items
        .map((d) => {
          const top = (rack.heightU - (d.uStart + d.h - 1)) * u;
          return `<div class="rk__dev" style="top:${top}mm;height:${d.h * u - 0.4}mm"><b>${esc(d.name)}</b><span>${esc(d.model)}</span></div>`;
        })
        .join('');
      const lines = Array.from({ length: rack.heightU - 1 }, (_, i) => `<i class="rk__line" style="top:${(i + 1) * u}mm"></i>`).join('');
      const used = items.reduce((s, d) => s + d.h, 0);
      return `<div class="rk"><h3>${esc(rack.name)}</h3><p>${esc(rack.location) || '&nbsp;'} · ${tr('{0}/{1}U 사용', { 0: used, 1: rack.heightU })}</p>
        <div class="rk__frame"><div class="rk__units">${units}</div><div class="rk__body" style="height:${rack.heightU * u}mm">${lines}${devs}</div></div></div>`;
    })
    .join('');
  return `<section class="page"><h2>${tr('랙 구성도')} <small>${esc(title)}${meta.drawingNo ? ` · ${esc(meta.drawingNo)}` : ''}</small></h2><div class="racks">${cols}</div></section>`;
}

/** 전원 회로·점검 결과·신호 변환기 쪽 */
function elecPage(title: string, meta: DiagramMeta, r: ElecReport) {
  const sub = `${esc(title)}${meta.drawingNo ? ` · ${esc(meta.drawingNo)}` : ''}`;
  const issues = r.issues.filter((i) => i.level !== 'info');
  return `<section class="page">
    <h2>${tr('전원 회로')} <small>${sub}</small></h2>
    <div class="sums"><span class="sum">${tr('오류 {0} · 주의 {1} · 참고 {2}', { 0: r.counts.error, 1: r.counts.warn, 2: r.counts.info })}</span></div>
    <table class="cables">
      <thead><tr><th>${tr('장비')}</th><th>${tr('출력')}</th><th>${tr('전원')}</th><th>${tr('보호 장치')}</th><th>${tr('부하 수')}</th><th>${tr('부하 합계(A)')}</th><th>${tr('사용률')}</th><th>${tr('판정')}</th></tr></thead>
      <tbody>${r.circuits
        .map((c) => `<tr><td>${esc(c.device)}</td><td>${esc(c.port)}</td><td class="mono">${esc(c.elec)}</td><td>${esc(c.protect)}</td><td class="num">${c.loads}</td><td class="num">${c.loadA}${c.est ? tr(' (추정)') : ''}${c.unknown ? tr(' +미입력 {0}', { 0: c.unknown }) : ''}</td><td class="num">${c.usage != null ? `${c.usage}%` : ''}</td><td${c.verdict === 'error' || c.verdict === 'warn' ? ' class="warn"' : ''}>${verdictLabel(c.verdict)}</td></tr>`)
        .join('')}</tbody>
    </table>
    ${issues.length ? `<h2 style="margin-top:8mm">${tr('점검 결과')} <small>${tr('오류·주의 {0}건', { 0: issues.length })}</small></h2>
    <table class="cables"><thead><tr><th style="width:18mm">${tr('구분')}</th><th style="width:28mm">${tr('항목')}</th><th>${tr('내용')}</th></tr></thead>
      <tbody>${issues.map((i) => `<tr><td${i.level === 'error' ? ' class="warn"' : ''}>${levelLabel(i.level)}</td><td>${esc(i.kind)}</td><td>${esc(i.msg)}</td></tr>`).join('')}</tbody></table>` : ''}
    ${r.converters.length ? `<h2 style="margin-top:8mm">${tr('신호 변환기')} <small>${tr('{0}대', { 0: r.converters.length })}</small></h2>
    <table class="cables"><thead><tr><th>${tr('장비')}</th><th>${tr('모델')}</th><th>${tr('입력')}</th><th>${tr('출력')}</th></tr></thead>
      <tbody>${r.converters.map((c) => `<tr><td>${esc(c.device)}</td><td class="mono">${esc(c.model)}</td><td>${esc(c.from.join(' / '))}</td><td>${esc(c.to.join(' / '))}</td></tr>`).join('')}</tbody></table>` : ''}
  </section>`;
}

/** 핀맵·결선표 쪽 */
function pinPage(title: string, meta: DiagramMeta, p: { pins: PinRow[]; wires: WireRow[] }) {
  const sub = `${esc(title)}${meta.drawingNo ? ` · ${esc(meta.drawingNo)}` : ''}`;
  return `<section class="page">
    ${p.pins.length ? `<h2>${tr('핀맵')} <small>${sub}</small></h2>
    <table class="cables"><thead><tr><th>${tr('장비')}</th><th>${tr('포트')}</th><th>${tr('커넥터')}</th><th>${tr('핀')}</th><th>${tr('신호·기능')}</th><th>${tr('선 색')}</th><th>${tr('연결 끝')}</th></tr></thead>
      <tbody>${p.pins.filter((x) => !x.harness).map((x) => `<tr><td>${esc(x.device)}</td><td>${esc(x.port)}</td><td>${esc(x.connector)}${x.part ? `<br><span class="pg">${esc(x.part)}</span>` : ''}</td><td class="mono">${esc(x.pin)}</td><td>${esc(x.name)}</td><td>${esc(x.wire)}</td><td>${esc(x.ends)}</td></tr>`).join('')}</tbody></table>
    <p class="pg">${tr('* 결선표 없이 같은 핀 번호로 이어 본 구간 포함')}</p>` : ''}
    ${p.wires.length ? `<h2 style="margin-top:8mm">${tr('결선표 · 하네스 결선')} <small>${tr('{0}선', { 0: p.wires.length })}</small></h2>
    <table class="cables"><thead><tr><th>${tr('케이블·하네스')}</th><th>${tr('선 번호')}</th><th>${tr('출발')}</th><th>${tr('도착')}</th><th>${tr('출발 핀')}</th><th>${tr('도착 핀')}</th><th>${tr('선 색')}</th><th>${tr('굵기')}</th><th>${tr('신호·비고')}</th></tr></thead>
      <tbody>${p.wires.map((w) => `<tr><td class="mono">${w.kind === 'harness' ? tr('하네스') + ' ' : ''}${esc(w.cableNo)}</td><td class="mono">${esc(w.mark)}</td><td>${esc(w.from)}</td><td>${esc(w.to)}</td><td class="mono">${esc(w.a)}</td><td class="mono">${esc(w.b)}</td><td>${esc(w.color)}</td><td>${esc(w.gauge)}</td><td>${esc(w.note)}</td></tr>`).join('')}</tbody></table>` : ''}
  </section>`;
}

/** 단자도 쪽: 단자대마다 표 */
function termPage(title: string, meta: DiagramMeta, rows: TerminalRow[]) {
  const sub = `${esc(title)}${meta.drawingNo ? ` · ${esc(meta.drawingNo)}` : ''}`;
  const strips = [...new Set(rows.map((r) => r.nodeId))];
  return strips
    .map((id, i) => {
      const rs = rows.filter((r) => r.nodeId === id);
      return `<section class="page">
    <h2>${tr('단자도')} · ${esc(rs[0].strip)} <small>${sub}${strips.length > 1 ? ` · ${i + 1}/${strips.length}` : ''}</small></h2>
    <table class="cables"><thead><tr><th style="width:18mm">${tr('단자')}</th><th>${tr('신호·기능')}</th><th>${tr('외부측')}</th><th style="width:16mm">${tr('점퍼')}</th><th>${tr('내부측')}</th><th>${tr('비고')}</th></tr></thead>
      <tbody>${rs
        .map((r) => `<tr><td class="mono">${esc(r.strip)}:${esc(r.terminal)}</td><td>${esc(r.name)}</td><td>${r.a.map(esc).join('<br>')}</td><td class="mono">${esc(r.bridge)}</td><td>${r.b.map(esc).join('<br>')}</td><td>${esc(r.note)}</td></tr>`)
        .join('')}</tbody></table>
  </section>`;
    })
    .join('');
}

/** 리비전 기록 전체 (표제란에 다 안 들어갈 때) */
function revisionPage(title: string, meta: DiagramMeta) {
  const revs = [...(meta.revisions ?? [])].reverse();
  return `<section class="page">
    <h2>${tr('리비전 기록')} <small>${esc(title)}${meta.drawingNo ? ` · ${esc(meta.drawingNo)}` : ''} · ${tr('지금 Rev {0}', { 0: esc(meta.revision) })}</small></h2>
    <table class="cables">
      <thead><tr><th>REV</th><th>${tr('날짜')}</th><th>${tr('내용')}</th><th>${tr('작성')}</th><th>${tr('검토')}</th><th>${tr('승인')}</th></tr></thead>
      <tbody>${revs.map((r) => `<tr><td class="mono">${esc(r.rev)}</td><td>${esc(r.date)}</td><td class="rvdesc">${esc(r.desc)}</td><td>${esc(r.by)}</td><td>${esc(r.checked ?? '')}</td><td>${esc(r.approved ?? '')}</td></tr>`).join('')}</tbody>
    </table>
  </section>`;
}
