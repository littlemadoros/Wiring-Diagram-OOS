/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useEffect, useRef, useState } from 'react';
import { useReactFlow, useViewport } from '@xyflow/react';
import type { PageBackground } from '../types';
import { dist, fmtMm, mmPerUnitFrom, mmPerUnitFromPaper, scaleBar, type XY } from '../lib/scale';
import { tr } from '../i18n';

interface Props {
  bg: PageBackground;
  /** 축척을 정함 (도면 1칸 = mm) */
  onApply: (mmPerUnit: number) => void;
  onCancel: () => void;
}

/**
 * 축척 맞추기: 배경 위 두 점을 찍고 실제 거리 입력 (Shift: 가로·세로로 곧게)
 * PDF 배경이면 "도면 축척 1:N"으로도
 */
export function ScaleTool({ bg, onApply, onCancel }: Props) {
  const { screenToFlowPosition, flowToScreenPosition } = useReactFlow();
  useViewport(); // 확대·이동 때 다시 그림
  const [pts, setPts] = useState<XY[]>([]);
  const [hover, setHover] = useState<XY | null>(null);
  const [len, setLen] = useState('');
  const [unit, setUnit] = useState<'mm' | 'm'>('mm');
  const [ratio, setRatio] = useState('100');
  const host = useRef<HTMLDivElement>(null);

  const straight = (a: XY | undefined, p: XY, shift: boolean) => (a && shift ? (Math.abs(p.x - a.x) > Math.abs(p.y - a.y) ? { x: p.x, y: a.y } : { x: a.x, y: p.y }) : p);

  useEffect(() => {
    const canvas = host.current?.parentElement;
    if (!canvas) return;
    const inside = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      return canvas.contains(t) && !t.closest('.scale-tool__panel, .edge-btn, .react-flow__controls, .react-flow__minimap');
    };
    const down = (e: PointerEvent) => {
      if (!inside(e) || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      // 격자에 맞추지 않음: 축척은 찍은 자리 그대로 재야 정확함
      const p = screenToFlowPosition({ x: e.clientX, y: e.clientY }, { snapToGrid: false });
      setPts((ps) => (ps.length >= 2 ? [p] : [...ps, straight(ps[0], p, e.shiftKey)]));
    };
    const move = (e: PointerEvent) => {
      if (!inside(e)) return setHover(null);
      setHover(screenToFlowPosition({ x: e.clientX, y: e.clientY }, { snapToGrid: false }));
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointermove', move, true);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('keydown', key, true);
    };
  }, [screenToFlowPosition, onCancel]);

  const rect = host.current?.parentElement?.getBoundingClientRect();
  const toLocal = (p: XY) => {
    const s = flowToScreenPosition(p);
    return { x: s.x - (rect?.left ?? 0), y: s.y - (rect?.top ?? 0) };
  };
  const end = pts.length === 1 && hover ? hover : pts[1];
  const a = pts[0] ? toLocal(pts[0]) : null;
  const b = end ? toLocal(end) : null;
  const d = pts.length === 2 ? dist(pts[0], pts[1]) : 0;
  const realMm = (Number(len.replace(',', '.')) || 0) * (unit === 'm' ? 1000 : 1);
  const fromPts = pts.length === 2 ? mmPerUnitFrom(pts[0], pts[1], realMm) : null;
  const fromPaper = bg.paperMm ? mmPerUnitFromPaper(bg, Number(ratio)) : null;

  return (
    <div className="scale-tool" ref={host}>
      <svg className="scale-tool__svg">
        {a && b && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />}
        {[a, pts.length === 2 ? b : null].map((p, i) => p && <circle key={i} cx={p.x} cy={p.y} r={5} />)}
      </svg>
      <div className="scale-tool__panel" role="dialog" aria-label={tr('축척 맞추기')}>
        <b>{tr('축척 맞추기')}</b>
        {pts.length < 2 ? (
          <p className="hint">{pts.length === 0 ? tr('배경에서 길이를 아는 두 점 중 첫 점을 찍으세요 (예: 기둥 사이, 문 폭). Shift: 가로·세로로 곧게') : tr('두 번째 점을 찍으세요.')}</p>
        ) : (
          <div className="scale-tool__row">
            <span>{tr('두 점 사이 실제 거리')}</span>
            <input autoFocus aria-label={tr('실제 거리')} inputMode="decimal" value={len} onChange={(e) => setLen(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && fromPts && onApply(fromPts)} />
            <select aria-label={tr('단위')} value={unit} onChange={(e) => setUnit(e.target.value as 'mm' | 'm')}>
              <option value="mm">mm</option>
              <option value="m">m</option>
            </select>
            <button className="btn btn--sm btn--primary" disabled={!fromPts} onClick={() => fromPts && onApply(fromPts)}>{tr('적용')}</button>
            <button className="btn btn--sm" onClick={() => setPts([])}>{tr('다시 찍기')}</button>
            <small className="muted">{tr('도면 {0}칸', { 0: Math.round(d) })}{fromPts ? ` → ${tr('1칸 = {0}', { 0: fmtMm(fromPts) })}` : ''}</small>
          </div>
        )}
        {bg.paperMm && (
          <div className="scale-tool__row">
            <span>{tr('또는 PDF 도면 축척')} 1 :</span>
            <input aria-label={tr('도면 축척')} inputMode="numeric" value={ratio} onChange={(e) => setRatio(e.target.value.replace(/\D/g, ''))} style={{ width: 70 }} />
            <button className="btn btn--sm" disabled={!fromPaper} onClick={() => fromPaper && onApply(fromPaper)}>{tr('축척으로 적용')}</button>
            <small className="muted">{tr('종이 {0}×{1}mm', { 0: bg.paperMm[0], 1: bg.paperMm[1] })}</small>
          </div>
        )}
        <button className="btn btn--sm scale-tool__close" onClick={onCancel}>{tr('취소')} (Esc)</button>
      </div>
    </div>
  );
}

/** 축척 막대 (배경에 축척이 있을 때 왼쪽 아래) */
export function ScaleBar({ mmPerUnit }: { mmPerUnit: number }) {
  const { zoom } = useViewport();
  const s = scaleBar(mmPerUnit, zoom);
  return (
    <div className="scale-bar" title={tr('배경 축척: 1칸 = {0}', { 0: fmtMm(mmPerUnit) })}>
      <span className="scale-bar__bar" style={{ width: s.px }} />
      <span>{s.label}</span>
    </div>
  );
}
