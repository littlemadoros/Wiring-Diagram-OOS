/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useState } from 'react';
import { csvCell } from '../lib/graph';
import { saveCsv } from '../lib/fileio';
import { assignWireNumbers, DEFAULT_WIRE_OPTIONS, wireLabels, type WireNumOptions, type WireScheme } from '../lib/wirenum';
import type { CableEdge, DeviceNode } from '../types';
import CommitNumber from './CommitNumber';
import { useModalKeys } from './useModalKeys';
import { tr } from '../i18n';

const SCHEMES: [WireScheme, string, string][] = [
  ['cable', tr('케이블 번호-순번'), tr('C-012-1, C-012-2 … (하네스는 H1-1 …). 케이블을 보면 바로 찾기 쉬움')],
  ['serial', tr('일련번호'), tr('W001, W002 … 도면 전체에서 겹치지 않는 번호')],
  ['potential', tr('전위 번호'), tr('전기적으로 이어진 선(결선표·하네스·같은 단자·점퍼)은 같은 번호. 제어반 도면 방식')],
];

interface Props {
  title: string;
  nodes: DeviceNode[];
  edges: CableEdge[];
  onApply: (r: { nodes: DeviceNode[]; edges: CableEdge[]; changed: number }) => void;
  onClose: () => void;
}

/** 선 번호 자동 부여 + 전선 라벨 목록 */
export default function WireNumberDialog({ title, nodes, edges, onApply, onClose }: Props) {
  const [o, setO] = useState<WireNumOptions>(DEFAULT_WIRE_OPTIONS);
  const root = useModalKeys(onClose);
  const preview = assignWireNumbers(nodes, edges, o);
  const sample = wireLabels(preview.nodes, preview.edges).slice(0, 8);
  const set = (patch: Partial<WireNumOptions>) => setO((x) => ({ ...x, ...patch }));

  const exportLabels = () => {
    const rows = wireLabels(nodes, edges);
    const line = (c: string[]) => c.map(csvCell).join(',');
    const csv = '﻿' + [line([tr('선 번호'), tr('한쪽 끝'), tr('다른 쪽 끝'), tr('선 색'), tr('굵기'), tr('케이블·하네스')]), ...rows.map((r) => line([r.mark, r.from, r.to, r.color, r.gauge, r.source]))].join('\r\n');
    saveCsv(title, csv, tr('전선라벨'));
  };

  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal wn" role="dialog" aria-modal="true" aria-label={tr('선 번호 자동 부여')} ref={root} onKeyDown={(e) => e.stopPropagation()}>
        <header className="lib__head">
          <h2>{tr('선 번호 자동 부여')}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={tr('닫기')}>×</button>
        </header>
        <div className="wn__body">
          <p className="muted">{tr('케이블 결선표와 하네스 결선에 적힌 선 {0}개에 번호를 매깁니다. 결선표가 없는 케이블은 대상이 아닙니다.', { 0: preview.total })}</p>
          {SCHEMES.map(([k, l, d]) => (
            <label key={k} className={`wn__opt ${o.scheme === k ? 'is-on' : ''}`}>
              <input type="radio" name="scheme" checked={o.scheme === k} onChange={() => set({ scheme: k })} />
              <span><b>{l}</b><small className="muted">{d}</small></span>
            </label>
          ))}
          {o.scheme !== 'cable' && (
            <div className="field-grid field-grid--3">
              <label className="field"><span>{tr('앞글자')}</span><input value={o.prefix} onChange={(e) => set({ prefix: e.target.value })} /></label>
              <label className="field"><span>{tr('시작 번호')}</span><CommitNumber value={o.start} min={0} max={99999} onCommit={(v) => set({ start: v })} /></label>
              <label className="field"><span>{tr('자리수')}</span><CommitNumber value={o.digits} min={1} max={6} onCommit={(v) => set({ digits: v })} /></label>
            </div>
          )}
          <label className="check">
            <input type="checkbox" checked={o.overwrite} onChange={(e) => set({ overwrite: e.target.checked })} />
            <span>{tr('이미 적힌 선 번호도 다시 매기기')}{' '}<small>{tr('(끄면 빈 칸만 채움)')}</small></span>
          </label>
          <h4>{tr('미리 보기')}{' '}<small className="muted">{tr('바뀌는 선 {0}개', { 0: preview.changed })}</small></h4>
          <table className="lib__table">
            <thead><tr><th>{tr('선 번호')}</th><th>{tr('한쪽 끝')}</th><th>{tr('다른 쪽 끝')}</th><th>{tr('선 색')}</th></tr></thead>
            <tbody>
              {sample.map((r, i) => <tr key={i}><td className="mono">{r.mark}</td><td>{r.from}</td><td>{r.to}</td><td>{r.color}</td></tr>)}
              {sample.length === 0 && <tr><td colSpan={4} className="muted">{tr('결선표가 있는 케이블이나 하네스가 없습니다.')}</td></tr>}
            </tbody>
          </table>
        </div>
        <footer className="pe__foot">
          <button className="btn" onClick={exportLabels} title={tr('지금 선 번호로 전선 라벨 인쇄용 CSV')}>{tr('라벨 목록 CSV…')}</button>
          <span style={{ flex: 1 }} />
          <button className="btn" onClick={onClose}>{tr('닫기')}</button>
          <button className="btn btn--primary" disabled={!preview.changed} onClick={() => onApply(preview)}>
            {tr('{0}개 적용', { 0: preview.changed })}</button>
        </footer>
      </div>
    </div>
  );
}
