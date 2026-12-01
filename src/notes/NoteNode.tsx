/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { NodeResizer, type Node, type NodeProps } from '@xyflow/react';
import { memo } from 'react';
import type { Note } from '../types';
import { SymbolSvg } from './symbols';
import { tr } from '../i18n';

export type NoteData = Note & Record<string, unknown>;
export type NoteNodeT = Node<NoteData, 'note'>;

const DEF_COLOR = '#0f172a';

/** 화살표·선: 상자 가운데를 지나는 선을 회전 */
function ArrowSvg({ n }: { n: Note }) {
  const c = n.color ?? DEF_COLOR;
  const sw = 3;
  const w = n.w;
  const h = n.h;
  const cx = w / 2;
  const cy = h / 2;
  const len = Math.max(10, w - 8);
  const x1 = cx - len / 2;
  const x2 = cx + len / 2;
  const head = n.kind === 'arrow' ? n.head ?? 'end' : 'none';
  const ah = 12;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="note__svg">
      <g transform={`rotate(${n.rotate ?? 0} ${cx} ${cy})`}>
        <line x1={head === 'both' ? x1 + ah * 0.8 : x1} y1={cy} x2={head !== 'none' ? x2 - ah * 0.8 : x2} y2={cy} stroke={c} strokeWidth={sw} strokeDasharray={n.dashed ? '8 5' : undefined} strokeLinecap="round" />
        {head !== 'none' && <polygon points={`${x2},${cy} ${x2 - ah},${cy - ah / 2} ${x2 - ah},${cy + ah / 2}`} fill={c} />}
        {head === 'both' && <polygon points={`${x1},${cy} ${x1 + ah},${cy - ah / 2} ${x1 + ah},${cy + ah / 2}`} fill={c} />}
      </g>
    </svg>
  );
}

/** 사각형·둥근 사각형·원·말풍선 */
function ShapeSvg({ n }: { n: Note }) {
  const c = n.color ?? DEF_COLOR;
  const fill = n.fill || (n.kind === 'callout' ? '#fffbeb' : 'none');
  const sw = 2;
  const w = n.w;
  const h = n.h;
  const dash = n.dashed ? '7 4' : undefined;
  if (n.kind === 'ellipse') return <svg width={w} height={h} className="note__svg"><ellipse cx={w / 2} cy={h / 2} rx={w / 2 - sw} ry={h / 2 - sw} fill={fill} stroke={c} strokeWidth={sw} strokeDasharray={dash} /></svg>;
  if (n.kind === 'callout') {
    // 꼬리 길이만큼 상자를 줄이고 꼬리 방향으로 삼각형
    const t = 16;
    const tail = n.tail ?? 'bottom';
    const bx = tail === 'left' ? t : sw;
    const by = tail === 'top' ? t : sw;
    const bw = w - sw - (tail === 'left' || tail === 'right' ? t : sw);
    const bh = h - sw - (tail === 'top' || tail === 'bottom' ? t : sw);
    const r = 8;
    const tailPath =
      tail === 'bottom' ? `M${bx + bw * 0.25} ${by + bh} L${bx + bw * 0.18} ${h - 1} L${bx + bw * 0.4} ${by + bh}` :
      tail === 'top' ? `M${bx + bw * 0.25} ${by} L${bx + bw * 0.18} 1 L${bx + bw * 0.4} ${by}` :
      tail === 'left' ? `M${bx} ${by + bh * 0.35} L1 ${by + bh * 0.25} L${bx} ${by + bh * 0.6}` :
      `M${bx + bw} ${by + bh * 0.35} L${w - 1} ${by + bh * 0.25} L${bx + bw} ${by + bh * 0.6}`;
    return (
      <svg width={w} height={h} className="note__svg">
        <path d={tailPath} fill={fill} stroke={c} strokeWidth={sw} strokeLinejoin="round" />
        <rect x={bx} y={by} width={bw} height={bh} rx={r} fill={fill} stroke={c} strokeWidth={sw} strokeDasharray={dash} />
        {/* 꼬리와 상자 이음매 가리기 */}
        <path d={tailPath} fill={fill} stroke="none" />
      </svg>
    );
  }
  return <svg width={w} height={h} className="note__svg"><rect x={sw / 2} y={sw / 2} width={w - sw} height={h - sw} rx={n.kind === 'roundrect' ? 12 : 0} fill={fill} stroke={c} strokeWidth={sw} strokeDasharray={dash} /></svg>;
}

/** 말풍선 글자 영역 (꼬리 쪽 여백) */
const calloutPad = (n: Note) => {
  const t = n.kind === 'callout' ? 16 : 0;
  const tail = n.tail ?? 'bottom';
  return { paddingTop: tail === 'top' ? t : 0, paddingBottom: tail === 'bottom' ? t : 0, paddingLeft: tail === 'left' ? t : 0, paddingRight: tail === 'right' ? t : 0 };
};

function NoteView({ data: n, selected }: NodeProps<NoteNodeT>) {
  const textual = n.kind === 'text' || n.kind === 'callout' || n.kind === 'rect' || n.kind === 'roundrect' || n.kind === 'ellipse';
  const keepRatio = n.kind === 'symbol';
  return (
    <div className={`note note--${n.kind}`} style={{ width: n.w, height: n.h }}>
      <NodeResizer isVisible={selected} minWidth={n.kind === 'line' || n.kind === 'arrow' ? 30 : 24} minHeight={n.kind === 'line' || n.kind === 'arrow' ? 16 : 24} keepAspectRatio={keepRatio} color="#0d9488" />
      {(n.kind === 'arrow' || n.kind === 'line') && <ArrowSvg n={n} />}
      {(n.kind === 'rect' || n.kind === 'roundrect' || n.kind === 'ellipse' || n.kind === 'callout') && <ShapeSvg n={n} />}
      {n.kind === 'symbol' && <SymbolSvg id={n.symbol} color={n.color ?? DEF_COLOR} />}
      {n.kind === 'image' && (n.image ? <img src={n.image} alt="" draggable={false} /> : <span className="note__empty">{tr('그림 없음')}</span>)}
      {textual && n.text && (
        <div
          className="note__text"
          style={{
            color: n.color ?? DEF_COLOR,
            fontSize: n.fontSize ?? 13,
            background: n.kind === 'text' ? n.fill || 'transparent' : 'transparent',
            ...calloutPad(n),
          }}
        >
          {n.text}
        </div>
      )}
      {textual && !n.text && selected && <div className="note__text note__placeholder">{tr('오른쪽에서 글 입력')}</div>}
    </div>
  );
}

export default memo(NoteView);
