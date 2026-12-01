/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useMemo, useState } from 'react';
import { applySpec, findSpec, latestSpecs, specChanges } from '../lib/specs';
import type { CableEdge, DeviceNode, DeviceSpec } from '../types';
import { useModalKeys } from './useModalKeys';
import { tr } from '../i18n';

interface Props {
  nodes: DeviceNode[];
  edges: CableEdge[];
  /** 라이브러리 + 도면 사본 */
  pool: DeviceSpec[];
  /** 처음 선택할 장비 */
  initial: string[];
  /** 같은 규격(또는 갱신 가능한 모든) 장비를 후보로 */
  candidates: string[];
  pageName: (id?: string) => string;
  onApply: (r: { nodes: DeviceNode[]; edges: CableEdge[]; count: number; dropped: number }) => void;
  onClose: () => void;
}

/** 규격 갱신 적용: 장비별로 바뀌는 항목·끊기는 케이블 미리 보기 → 한 번에 적용 (Ctrl+Z 한 번으로 되돌림) */
export default function SpecApplyDialog({ nodes, edges, pool, initial, candidates, pageName, onApply, onClose }: Props) {
  const root = useModalKeys(onClose);
  const [sel, setSel] = useState<Set<string>>(() => new Set(initial));
  const [reset, setReset] = useState(false);
  const latest = useMemo(() => latestSpecs(pool), [pool]);
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  /** 장비마다 적용할 규격: 최신 버전 (없으면 연결된 버전) */
  const target = (n: DeviceNode) => {
    const l = n.data.spec!;
    return latest.get(l.id) ?? findSpec(pool, l.id, l.ver);
  };

  const rows = candidates
    .map((id) => byId.get(id))
    .filter((n): n is DeviceNode => !!n?.data.spec)
    .map((n) => {
      const s = target(n);
      return { n, s, changes: s ? specChanges(n, s, !reset) : [] };
    });

  const result = (() => {
    let es = edges;
    let dropped = 0;
    const next = new Map<string, DeviceNode>();
    for (const { n, s } of rows) {
      if (!sel.has(n.id) || !s) continue;
      const r = applySpec(n, s, es, !reset);
      es = r.edges;
      dropped += r.dropped;
      next.set(n.id, r.node);
    }
    return { nodes: nodes.map((n) => next.get(n.id) ?? n), edges: es, count: next.size, dropped };
  })();

  const toggle = (id: string) => setSel((s) => {
    const x = new Set(s);
    if (x.has(id)) x.delete(id);
    else x.add(id);
    return x;
  });

  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal wn spec-apply" role="dialog" aria-modal="true" aria-label={tr('규격 갱신 적용')} ref={root} onKeyDown={(e) => e.stopPropagation()}>
        <header className="lib__head">
          <h2>{tr('규격 갱신 적용')}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={tr('닫기')}>×</button>
        </header>
        <div className="wn__body">
          <p className="muted">{tr('규격 항목(모델·부품번호·포트·핀맵·전원·접지·랙 높이·사진)만 바뀌고, 장비 이름·위치·자산번호·시리얼·IP·랙 위치는 그대로입니다. 포트가 바뀌면 케이블은 같은 이름(없으면 같은 신호 순서)의 포트로 옮기고, 짝이 없으면 끊습니다.')}</p>
          <label className="check">
            <input type="checkbox" checked={reset} onChange={(e) => setReset(e.target.checked)} />
            <span>{tr('이 장비에서 고친 항목도 규격대로 되돌리기')}{' '}<small>{tr('(끄면 고친 항목은 그대로 둠)')}</small></span>
          </label>
          <table className="lib__table spec-apply__table">
            <thead><tr><th style={{ width: 28 }} /><th>{tr('장비')}</th><th>{tr('규격')}</th><th>{tr('바뀌는 항목')}</th></tr></thead>
            <tbody>
              {rows.map(({ n, s, changes }) => {
                const l = n.data.spec!;
                const real = changes.filter((c) => !c.kept);
                return (
                  <tr key={n.id} className={sel.has(n.id) ? 'is-on' : ''}>
                    <td><input type="checkbox" checked={sel.has(n.id)} disabled={!s} onChange={() => toggle(n.id)} aria-label={n.data.name} /></td>
                    <td><b>{n.data.name}</b><br /><small className="muted">{pageName(n.data.pageId)}{n.data.location ? ` · ${n.data.location}` : ''}</small></td>
                    <td className="nowrap">{s?.title ?? '?'}<br /><small className="muted">v{l.ver}{s && s.ver !== l.ver ? ` → v${s.ver}` : ''}</small></td>
                    <td>
                      {real.length === 0 && <span className="muted">{tr('바뀌는 항목 없음 (버전 번호만)')}</span>}
                      {real.map((c) => <div key={c.field}><b>{c.label}</b> <span className="muted">{c.detail}</span></div>)}
                      {changes.filter((c) => c.kept).map((c) => <div key={c.field} className="muted">{tr('↺ {0}: 이 장비에서 고친 값 유지', { 0: c.label })}</div>)}
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && <tr><td colSpan={4} className="muted">{tr('대상 장비가 없습니다.')}</td></tr>}
            </tbody>
          </table>
          {result.dropped > 0 && <p className="spec-apply__warn">{tr('⚠ 짝이 되는 포트가 없어 케이블 {0}개가 끊깁니다.', { 0: result.dropped })}</p>}
        </div>
        <footer className="pe__foot">
          <button className="btn btn--sm" onClick={() => setSel(new Set(rows.filter((r) => r.s).map((r) => r.n.id)))}>{tr('모두 선택')}</button>
          <button className="btn btn--sm" onClick={() => setSel(new Set())}>{tr('선택 해제')}</button>
          <span style={{ flex: 1 }} />
          <button className="btn" onClick={onClose}>{tr('닫기')}</button>
          <button className="btn btn--primary" disabled={!result.count} onClick={() => onApply(result)}>{tr('장비 {0}대 적용', { 0: result.count })}</button>
        </footer>
      </div>
    </div>
  );
}
