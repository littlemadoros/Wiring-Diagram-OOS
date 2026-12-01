/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { cableTotals, deviceTotals, formatLength, type CableRow, type DeviceRow } from '../lib/graph';
import { levelLabel, verdictLabel, type ElecReport, type PinRow, type WireRow } from '../lib/electrical';
import type { PatchRow } from '../lib/patch';
import type { TerminalRow } from '../lib/terminals';
import { signalColor, signalDef } from '../signals';
import { WireSwatch } from './PinLayout';
import { tr } from '../i18n';

export type ReportTab = 'cables' | 'devices' | 'patch' | 'elec' | 'pins' | 'terms';

interface Props {
  tab: ReportTab;
  onTab: (t: ReportTab) => void;
  cables: CableRow[];
  devices: DeviceRow[];
  patches: PatchRow[];
  elec: ElecReport;
  pinmap: { pins: PinRow[]; wires: WireRow[] };
  terms: TerminalRow[];
  showPatch: boolean;
  onRenumberPatch: () => void;
  selectedEdgeId?: string;
  selectedNodeId?: string;
  onSelectEdge: (id: string) => void;
  onSelectNode: (id: string) => void;
  onExport: () => void;
  onWireNumbers?: () => void;
  onClose: () => void;
}

/** 하단 보고서: 케이블 목록 / 장비 목록 */
export default function ReportPanel(p: Props) {
  const ct = cableTotals(p.cables);
  const dt = deviceTotals(p.devices);
  const mismatches = p.cables.filter((r) => r.mismatch).length;

  return (
    <section className="cables">
      <header className="cables__head">
        <div className="cables__title">
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={p.tab === 'cables'} className={p.tab === 'cables' ? 'is-on' : ''} onClick={() => p.onTab('cables')}>{tr('케이블 목록')}</button>
            <button role="tab" aria-selected={p.tab === 'devices'} className={p.tab === 'devices' ? 'is-on' : ''} onClick={() => p.onTab('devices')}>{tr('장비 목록')}</button>
            <button role="tab" aria-selected={p.tab === 'elec'} className={p.tab === 'elec' ? 'is-on' : ''} onClick={() => p.onTab('elec')} title={tr('AC/DC·전압·과부하·보호 장치·접지·신호 변환기')}>{tr('전원·점검')}{p.elec.counts.error ? <span className="tab-badge tab-badge--err">{p.elec.counts.error}</span> : p.elec.counts.warn ? <span className="tab-badge">{p.elec.counts.warn}</span> : null}
            </button>
            {(p.pinmap.pins.length > 0 || p.pinmap.wires.length > 0 || p.tab === 'pins') && (
              <button role="tab" aria-selected={p.tab === 'pins'} className={p.tab === 'pins' ? 'is-on' : ''} onClick={() => p.onTab('pins')}>{tr('핀맵·결선')}</button>
            )}
            {p.terms.length > 0 && (
              <button role="tab" aria-selected={p.tab === 'terms'} className={p.tab === 'terms' ? 'is-on' : ''} onClick={() => p.onTab('terms')}>{tr('단자도')}</button>
            )}
            {p.showPatch && (
              <button role="tab" aria-selected={p.tab === 'patch'} className={p.tab === 'patch' ? 'is-on' : ''} onClick={() => p.onTab('patch')}>{tr('패치 경로 {0}', { 0: p.patches.length })}</button>
            )}
          </div>
          {p.tab === 'cables' ? (
            <span className="totals">
              <b>{tr('{0}개 · {1}', { 0: ct.count, 1: formatLength(ct.lengthM) || '0m' })}</b>
              {ct.bySignal.map((t) => (
                <span key={t.signal} className="totals__item">
                  <i style={{ background: signalColor(t.signal) }} />
                  {tr('{0} {1}개 {2}', { 0: t.label, 1: t.count, 2: formatLength(t.lengthM) })}
                </span>
              ))}
              {ct.unknown > 0 && <span className="totals__warn">{tr('길이 미입력 {0}개', { 0: ct.unknown })}</span>}
              {mismatches > 0 && <span className="totals__warn">{tr('⚠ 변환기 필요 {0}건', { 0: mismatches })}</span>}
              {p.cables.some((r) => r.verify) && <span className="totals__warn">{tr('? 현장 확인 필요 {0}건', { 0: p.cables.filter((r) => r.verify).length })}</span>}
            </span>
          ) : p.tab === 'elec' ? (
            <span className="totals">
              <b>{tr('전원 회로 {0}개', { 0: p.elec.circuits.length })}</b>
              <span className="totals__item">{tr('오류 {0}', { 0: p.elec.counts.error })}</span>
              <span className="totals__item">{tr('주의 {0}', { 0: p.elec.counts.warn })}</span>
              <span className="totals__item">{tr('참고 {0}', { 0: p.elec.counts.info })}</span>
              {p.elec.converters.length > 0 && <span className="totals__item">{tr('신호 변환기 {0}대', { 0: p.elec.converters.length })}</span>}
            </span>
          ) : p.tab === 'terms' ? (
            <span className="totals">
              <b>{tr('단자대 {0}개 · 단자 {1}개', { 0: new Set(p.terms.map((r) => r.nodeId)).size, 1: p.terms.length })}</b>
              <span className="totals__item">{tr('선 물린 단자 {0}', { 0: p.terms.filter((r) => r.a.length + r.b.length > 0).length })}</span>
            </span>
          ) : p.tab === 'pins' ? (
            <span className="totals">
              <b>{tr('핀맵 {0}핀 · 결선 {1}선', { 0: p.pinmap.pins.filter((r) => !r.harness).length, 1: p.pinmap.wires.length })}</b>
            </span>
          ) : p.tab === 'patch' ? (
            <span className="totals">
              <b>{tr('패치를 거치는 경로 {0}개', { 0: p.patches.length })}</b>
              {p.patches.some((x) => x.open) && <span className="totals__warn">{tr('패널에서 끝난 경로 {0}개', { 0: p.patches.filter((x) => x.open).length })}</span>}
            </span>
          ) : (
            <span className="totals">
              <b>{tr('{0}대 · 전원 {1}W', { 0: dt.count, 1: dt.powerW.toLocaleString() })}</b>
              {dt.powerUnknown > 0 && <span className="totals__warn">{tr('전력 미입력 {0}대', { 0: dt.powerUnknown })}</span>}
              {dt.bom.slice(0, 6).map((b) => (
                <span key={b.model + b.name} className="totals__item">{b.model || b.name} ×{b.count}</span>
              ))}
            </span>
          )}
        </div>
        <div>
          {p.tab === 'patch' && <button className="btn btn--sm" onClick={p.onRenumberPatch} title={tr('패치 경로의 케이블 번호를 C-005-A, C-005-B …로 정리')}>{tr('번호 A/B 정리')}</button>}
          {(p.tab === 'pins' || p.tab === 'terms') && p.onWireNumbers && (
            <button className="btn btn--sm" onClick={p.onWireNumbers} title={tr('결선표·하네스 결선의 선 번호를 규칙에 따라 자동으로 매김')}>{tr('선 번호 자동 부여…')}</button>
          )}
          {p.tab !== 'patch' && <button className="btn btn--sm" onClick={p.onExport}>{tr('CSV(엑셀) 내보내기')}</button>}
          <button className="icon-btn" onClick={p.onClose} title={tr('닫기')}>×</button>
        </div>
      </header>
      <div className="cables__scroll">
        {p.tab === 'cables' ? (
          <table>
            <thead>
              <tr><th>{tr('케이블')}</th><th>{tr('신호')}</th><th>{tr('종류')}</th><th>{tr('출발 장비')}</th><th>{tr('출발 포트')}</th><th></th><th>{tr('도착 장비')}</th><th>{tr('도착 포트')}</th><th className="num">{tr('길이')}</th><th>{tr('비고')}</th></tr>
            </thead>
            <tbody>
              {p.cables.map((r) => (
                <tr key={r.id} className={r.id === p.selectedEdgeId ? 'is-selected' : ''} onClick={() => p.onSelectEdge(r.id)}>
                  <td className="mono">{r.cableNo}</td>
                  <td>
                    <span className="chip" style={{ background: signalColor(r.signal) }}>{r.signalLabel}</span>
                    {r.mismatch && <span className="warn-chip" title={tr('양 끝 신호가 달라 변환기가 필요합니다')}>⚠ →{signalDef(r.mismatch).label}</span>}
                    {r.verify && <span className="warn-chip" title={tr('자료에 명시되지 않은 연결입니다')}>{tr('? 확인')}</span>}
                  </td>
                  <td>{r.cableType}</td>
                  <td>{r.from}{r.crossPage && <small className="pg"> [{r.fromPage}]</small>}</td>
                  <td className="muted">{r.fromPort}{r.connectorA && <small> · {r.connectorA}</small>}</td>
                  <td className="muted">→</td>
                  <td>{r.to}{r.crossPage && <small className="pg"> [{r.toPage}]</small>}</td>
                  <td className="muted">{r.toPort}{r.connectorB && <small> · {r.connectorB}</small>}</td>
                  <td className="num">{r.lengthEst && r.lengthM != null && <span className="muted" title={tr('배경 축척으로 추정한 길이')}>≈</span>}{formatLength(r.lengthM) || <span className="muted">-</span>}</td>
                  <td className="muted">{r.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : p.tab === 'elec' ? (
          <div className="elec-split">
            <div>
              <h4>{tr('점검 결과')}</h4>
              {p.elec.issues.length === 0 ? (
                <p className="muted">{tr('문제 없음. 포트의 ⋯ 에서 전압·전류·보호 장치를 입력하면 과부하·불일치를 점검합니다.')}</p>
              ) : (
                <ul className="iss">
                  {p.elec.issues.map((i, k) => (
                    <li key={k} onClick={() => (i.edgeId ? p.onSelectEdge(i.edgeId) : i.nodeId && p.onSelectNode(i.nodeId))}>
                      <span className={`lv lv--${i.level}`}>{levelLabel(i.level)}</span>
                      <span className="muted">{i.kind}</span>
                      <span>{i.msg}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h4>{tr('전원 회로 (출력별 부하)')}</h4>
              <table>
                <thead>
                  <tr><th>{tr('장비 · 출력')}</th><th>{tr('전원')}</th><th>{tr('보호 장치')}</th><th className="num">{tr('부하')}</th><th className="num">{tr('사용률')}</th><th>{tr('판정')}</th></tr>
                </thead>
                <tbody>
                  {p.elec.circuits.map((c) => (
                    <tr key={`${c.nodeId}|${c.portId}`} className={c.nodeId === p.selectedNodeId ? 'is-selected' : ''} onClick={() => p.onSelectNode(c.nodeId)}>
                      <td>{c.device} <span className="muted">· {c.port}</span></td>
                      <td className="mono">{c.elec || <span className="muted">-</span>}</td>
                      <td>{c.protect || <span className="muted">-</span>}</td>
                      <td className="num">
                        {c.loadA}A{c.est && <small className="muted">{' '}{tr('추정')}</small>}
                        {c.unknown > 0 && <small className="muted">{' '}{tr('+미입력 {0}', { 0: c.unknown })}</small>}
                      </td>
                      <td className="num">{c.usage != null ? `${c.usage}%` : '-'}</td>
                      <td className={`verdict--${c.verdict}`}>{verdictLabel(c.verdict)}</td>
                    </tr>
                  ))}
                  {p.elec.circuits.length === 0 && <tr><td colSpan={6} className="muted">{tr('전원 출력에 연결된 케이블이 없습니다.')}</td></tr>}
                </tbody>
              </table>
              {p.elec.converters.length > 0 && (
                <>
                  <h4>{tr('신호 변환기')}</h4>
                  <table>
                    <thead><tr><th>{tr('장비')}</th><th>{tr('모델')}</th><th>{tr('입력')}</th><th /><th>{tr('출력')}</th></tr></thead>
                    <tbody>
                      {p.elec.converters.map((c) => (
                        <tr key={c.nodeId} onClick={() => p.onSelectNode(c.nodeId)} className={c.nodeId === p.selectedNodeId ? 'is-selected' : ''}>
                          <td>{c.device}</td><td className="mono">{c.model}</td><td>{c.from.join(' / ')}</td><td className="muted">→</td><td>{c.to.join(' / ')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </div>
          </div>
        ) : p.tab === 'terms' ? (
          <table className="terms">
            <thead>
              <tr><th>{tr('단자')}</th><th>{tr('신호·기능')}</th><th>{tr('외부측 (케이블 · 선 · 반대쪽)')}</th><th>{tr('점퍼')}</th><th>{tr('내부측 (케이블 · 선 · 반대쪽)')}</th><th>{tr('비고')}</th></tr>
            </thead>
            <tbody>
              {p.terms.map((r) => (
                <tr key={`${r.nodeId}|${r.terminal}`} className={r.nodeId === p.selectedNodeId ? 'is-selected' : ''} onClick={() => p.onSelectNode(r.nodeId)}>
                  <td className="mono">{r.strip}:{r.terminal}</td>
                  <td>{r.name}</td>
                  <td>{r.a.map((x, i) => <div key={i}>{x}</div>)}</td>
                  <td className="mono">{r.bridge}</td>
                  <td>{r.b.map((x, i) => <div key={i}>{x}</div>)}</td>
                  <td className="muted">{r.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : p.tab === 'pins' ? (
          <div className="elec-split elec-split--pins">
            <div>
              <h4>{tr('핀맵 · 연결 끝')}{' '}<small className="muted">{tr('(* 결선표 없이 같은 핀 번호로 이어 본 구간 포함)')}</small></h4>
              <table>
                <thead><tr><th>{tr('장비 · 포트')}</th><th>{tr('커넥터')}</th><th>{tr('핀')}</th><th>{tr('신호·기능')}</th><th>{tr('선 색')}</th><th>{tr('연결 끝')}</th></tr></thead>
                <tbody>
                  {p.pinmap.pins.filter((r) => !r.harness).map((r, i) => (
                    <tr key={i} onClick={() => p.onSelectNode(r.nodeId)} className={r.nodeId === p.selectedNodeId ? 'is-selected' : ''}>
                      <td>{r.device} <span className="muted">· {r.port}</span></td>
                      <td className="muted" title={r.part}>{r.connector}</td>
                      <td className="mono">{r.pin}</td>
                      <td>{r.name}</td>
                      <td><WireSwatch name={r.wire} />{r.wire}</td>
                      <td className={r.ends ? '' : 'muted'}>{r.ends || '-'}</td>
                    </tr>
                  ))}
                  {p.pinmap.pins.length === 0 && <tr><td colSpan={6} className="muted">{tr('포트의 ⋯ → 핀맵 편집 또는 커넥터 라이브러리에서 입력합니다.')}</td></tr>}
                </tbody>
              </table>
            </div>
            <div>
              <h4>{tr('결선표 · 하네스 결선')}</h4>
              <table>
                <thead><tr><th>{tr('케이블·하네스')}</th><th>{tr('선 번호')}</th><th>{tr('출발 → 도착')}</th><th>{tr('핀')}</th><th>{tr('선 색')}</th><th>{tr('굵기')}</th><th>{tr('신호·비고')}</th></tr></thead>
                <tbody>
                  {p.pinmap.wires.map((w, i) => (
                    <tr
                      key={i}
                      onClick={() => (w.edgeId ? p.onSelectEdge(w.edgeId) : w.nodeId && p.onSelectNode(w.nodeId))}
                      className={(w.edgeId && w.edgeId === p.selectedEdgeId) || (w.nodeId && w.nodeId === p.selectedNodeId) ? 'is-selected' : ''}
                    >
                      <td className={w.kind === 'cable' ? 'mono' : ''}>{w.kind === 'harness' ? `⑂ ${w.cableNo}` : w.cableNo}</td>
                      <td className="mono">{w.mark}</td>
                      <td className="muted">{w.from} → {w.to}</td>
                      <td className="mono">{w.a} → {w.b}</td>
                      <td><WireSwatch name={w.color} />{w.color}</td>
                      <td>{w.gauge}</td>
                      <td>{w.note}</td>
                    </tr>
                  ))}
                  {p.pinmap.wires.length === 0 && <tr><td colSpan={7} className="muted">{tr('케이블 속성 → 결선표 편집, 하네스 장비 → 하네스 결선 편집에서 입력합니다.')}</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        ) : p.tab === 'patch' ? (
          <table>
            <thead>
              <tr><th>{tr('케이블')}</th><th>{tr('출발')}</th><th>{tr('경유 (패치)')}</th><th>{tr('도착')}</th><th className="num">{tr('길이 합계')}</th></tr>
            </thead>
            <tbody>
              {p.patches.map((r) => (
                <tr key={r.id} className={r.id === p.selectedEdgeId ? 'is-selected' : ''} onClick={() => p.onSelectEdge(r.id)}>
                  <td className="mono">{r.cables}</td>
                  <td>{r.from}</td>
                  <td className="muted">{r.via}</td>
                  <td>{r.to}{r.open && <span className="warn-chip">{' '}{tr('패널에서 끝남')}</span>}</td>
                  <td className="num">{formatLength(r.lengthM) || <span className="muted">-</span>}</td>
                </tr>
              ))}
              {p.patches.length === 0 && <tr><td colSpan={5} className="muted">{tr('패치 패널을 거치는 케이블이 없습니다.')}</td></tr>}
            </tbody>
          </table>
        ) : (
          <table>
            <thead>
              <tr><th>{tr('장비명')}</th><th>{tr('모델')}</th><th>{tr('부품번호')}</th><th>{tr('분류')}</th><th>{tr('페이지')}</th><th>{tr('설치 위치')}</th><th>{tr('랙')}</th><th>{tr('자산번호')}</th><th>{tr('시리얼')}</th><th>IP</th><th className="num">{tr('전력(W)')}</th><th className="num">{tr('포트')}</th></tr>
            </thead>
            <tbody>
              {p.devices.map((r) => (
                <tr key={r.id} className={r.id === p.selectedNodeId ? 'is-selected' : ''} onClick={() => p.onSelectNode(r.id)}>
                  <td>{r.name}</td>
                  <td className="mono">{r.model}</td>
                  <td className="mono">{r.partNo}</td>
                  <td className="muted">{tr(r.category)}</td>
                  <td className="muted">{r.page}</td>
                  <td>{r.location}</td>
                  <td>{r.rack || <span className="muted">-</span>}</td>
                  <td className="mono">{r.assetNo}</td>
                  <td className="muted">{r.serial}</td>
                  <td className="mono">{r.ip}</td>
                  <td className="num">{r.powerW ?? <span className="muted">-</span>}</td>
                  <td className="num">{r.ports}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
