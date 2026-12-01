/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import type { ReactNode } from 'react';
import type { AlignMode, ArcMode } from '../lib/arrange';
import type { DeviceView } from '../types';
import { tr } from '../i18n';

/** 16×16 작은 그림 */
const I = ({ children }: { children: ReactNode }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">{children}</svg>
);
const ICON: Record<AlignMode | ArcMode | 'dx' | 'dy', ReactNode> = {
  left: <I><path d="M2 1v14" /><rect x="4" y="3" width="9" height="3" /><rect x="4" y="9" width="5" height="3" /></I>,
  hcenter: <I><path d="M8 1v14" /><rect x="3" y="3" width="10" height="3" /><rect x="5" y="9" width="6" height="3" /></I>,
  right: <I><path d="M14 1v14" /><rect x="3" y="3" width="9" height="3" /><rect x="7" y="9" width="5" height="3" /></I>,
  top: <I><path d="M1 2h14" /><rect x="3" y="4" width="3" height="9" /><rect x="9" y="4" width="3" height="5" /></I>,
  vcenter: <I><path d="M1 8h14" /><rect x="3" y="3" width="3" height="10" /><rect x="9" y="5" width="3" height="6" /></I>,
  bottom: <I><path d="M1 14h14" /><rect x="3" y="3" width="3" height="9" /><rect x="9" y="7" width="3" height="5" /></I>,
  dx: <I><path d="M1 2v12M15 2v12" /><rect x="4" y="5" width="2.5" height="6" /><rect x="9.5" y="5" width="2.5" height="6" /></I>,
  dy: <I><path d="M2 1h12M2 15h12" /><rect x="5" y="4" width="6" height="2.5" /><rect x="5" y="9.5" width="6" height="2.5" /></I>,
  'arc-top': <I><path d="M2 13a6 7 0 0 1 12 0" strokeDasharray="1.5 2" /><circle cx="2.8" cy="11" r="1.4" /><circle cx="8" cy="5.2" r="1.4" /><circle cx="13.2" cy="11" r="1.4" /></I>,
  'arc-bottom': <I><path d="M2 3a6 7 0 0 0 12 0" strokeDasharray="1.5 2" /><circle cx="2.8" cy="5" r="1.4" /><circle cx="8" cy="10.8" r="1.4" /><circle cx="13.2" cy="5" r="1.4" /></I>,
  circle: <I><circle cx="8" cy="8" r="5.5" strokeDasharray="1.5 2" /><circle cx="8" cy="2.5" r="1.4" /><circle cx="13" cy="10.5" r="1.4" /><circle cx="3" cy="10.5" r="1.4" /></I>,
  row: <I><rect x="1" y="6" width="3.5" height="4" /><rect x="6.25" y="6" width="3.5" height="4" /><rect x="11.5" y="6" width="3.5" height="4" /></I>,
  column: <I><rect x="6" y="1" width="4" height="3.5" /><rect x="6" y="6.25" width="4" height="3.5" /><rect x="6" y="11.5" width="4" height="3.5" /></I>,
  grid: <I><rect x="2" y="2" width="5" height="5" /><rect x="9" y="2" width="5" height="5" /><rect x="2" y="9" width="5" height="5" /><rect x="9" y="9" width="5" height="5" /></I>,
};

const ALIGN: [AlignMode, string][] = [
  ['left', tr('왼쪽 맞춤')], ['hcenter', tr('가로 가운데 맞춤')], ['right', tr('오른쪽 맞춤')],
  ['top', tr('위 맞춤')], ['vcenter', tr('세로 가운데 맞춤')], ['bottom', tr('아래 맞춤')],
];
const ARRANGE: [ArcMode, string][] = [
  ['row', tr('가로 한 줄')], ['column', tr('세로 한 줄')], ['grid', tr('격자')],
  ['arc-top', tr('위쪽 반원 (테이블 좌석처럼, 왼쪽부터)')], ['arc-bottom', tr('아래쪽 반원')], ['circle', tr('원형 (12시부터 시계 방향)')],
];
const VIEWS: [DeviceView, string, string][] = [
  ['full', tr('전체'), tr('모든 포트 표시')],
  ['compact', tr('간단'), tr('케이블이 꽂힌 포트만 (선택하면 모두 펼침)')],
  ['icon', tr('아이콘'), tr('작은 아이콘 칩 (선택하면 펼침, 평면도 위 배치용)')],
];

interface Props {
  count: number;
  /** 선택한 장비들의 표시 크기 (섞여 있으면 null) */
  view: DeviceView | null;
  onAlign: (m: AlignMode) => void;
  onDistribute: (axis: 'x' | 'y') => void;
  onArrange: (m: ArcMode) => void;
  onView: (v: DeviceView) => void;
}

/** 장비를 여러 개 선택하면 캔버스 위에 뜨는 배치 도구 */
export default function ArrangeBar({ count, view, onAlign, onDistribute, onArrange, onView }: Props) {
  return (
    <div className="arrange-bar" role="toolbar" aria-label={tr('배치 도구')} onMouseDown={(e) => e.stopPropagation()}>
      <span className="arrange-bar__count">{tr('{0}대', { 0: count })}</span>
      <span className="sep" />
      {ALIGN.map(([m, t]) => <button key={m} title={t} aria-label={t} data-act={m} onClick={() => onAlign(m)}>{ICON[m]}</button>)}
      <span className="sep" />
      <button title={tr('가로 간격 균등 (3대 이상)')} aria-label={tr('가로 간격 균등')} data-act="dx" disabled={count < 3} onClick={() => onDistribute('x')}>{ICON.dx}</button>
      <button title={tr('세로 간격 균등 (3대 이상)')} aria-label={tr('세로 간격 균등')} data-act="dy" disabled={count < 3} onClick={() => onDistribute('y')}>{ICON.dy}</button>
      <span className="sep" />
      {ARRANGE.map(([m, t]) => <button key={m} title={t} aria-label={t} data-act={m} onClick={() => onArrange(m)}>{ICON[m]}</button>)}
      <span className="sep" />
      {VIEWS.map(([v, label, t]) => (
        <button key={v} title={tr('표시: {0}', { 0: t })} data-view={v} className={view === v ? 'is-on' : ''} onClick={() => onView(v)}>{label}</button>
      ))}
    </div>
  );
}
