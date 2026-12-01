/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 배치 도구: 선택한 장비 맞춤·간격 균등·원호/원형 배치
 * 위치는 장비 왼쪽 위 좌표(position), 크기는 화면에 그려진 크기(measured)를 씀.
 * 결과 좌표는 10 단위 격자에 맞춤.
 */
export interface Box {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export type AlignMode = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom';
export type ArcMode = 'arc-top' | 'arc-bottom' | 'circle' | 'row' | 'column' | 'grid';

const snap = (v: number) => Math.round(v / 10) * 10;
const cx = (b: Box) => b.x + b.w / 2;
const cy = (b: Box) => b.y + b.h / 2;

/** 새 위치 (바뀐 것만) */
export type Moves = Map<string, { x: number; y: number }>;

export function align(boxes: Box[], mode: AlignMode): Moves {
  const m: Moves = new Map();
  if (boxes.length < 2) return m;
  const minX = Math.min(...boxes.map((b) => b.x));
  const maxR = Math.max(...boxes.map((b) => b.x + b.w));
  const minY = Math.min(...boxes.map((b) => b.y));
  const maxB = Math.max(...boxes.map((b) => b.y + b.h));
  const midX = (minX + maxR) / 2;
  const midY = (minY + maxB) / 2;
  for (const b of boxes) {
    let { x, y } = b;
    if (mode === 'left') x = minX;
    if (mode === 'right') x = maxR - b.w;
    if (mode === 'hcenter') x = midX - b.w / 2;
    if (mode === 'top') y = minY;
    if (mode === 'bottom') y = maxB - b.h;
    if (mode === 'vcenter') y = midY - b.h / 2;
    m.set(b.id, { x: snap(x), y: snap(y) });
  }
  return m;
}

/** 간격 균등: 양 끝 장비는 그대로, 사이 장비를 같은 틈으로 */
export function distribute(boxes: Box[], axis: 'x' | 'y'): Moves {
  const m: Moves = new Map();
  if (boxes.length < 3) return m;
  const s = [...boxes].sort((a, b) => (axis === 'x' ? a.x - b.x : a.y - b.y));
  const first = s[0];
  const last = s[s.length - 1];
  const span = axis === 'x' ? last.x + last.w - first.x : last.y + last.h - first.y;
  const total = s.reduce((t, b) => t + (axis === 'x' ? b.w : b.h), 0);
  const gap = (span - total) / (s.length - 1);
  let pos = axis === 'x' ? first.x : first.y;
  for (const b of s) {
    m.set(b.id, axis === 'x' ? { x: snap(pos), y: b.y } : { x: b.x, y: snap(pos) });
    pos += (axis === 'x' ? b.w : b.h) + gap;
  }
  return m;
}

/**
 * 원호·원형·줄 배치
 * - arc-top: 선택 범위 위쪽 반원(왼쪽 → 위 → 오른쪽). 바카라 테이블 좌석처럼 둥근 쪽이 위일 때
 * - arc-bottom: 아래쪽 반원
 * - circle: 범위 안 타원 한 바퀴 (12시부터 시계 방향)
 * - row / column: 한 줄로 (간격 gap)
 * - grid: 가까운 정사각 격자
 * 순서는 지금 위치 기준 (반원·줄: 왼쪽부터, 세로줄: 위부터, 원: 중심 기준 각도)
 */
export function arrange(boxes: Box[], mode: ArcMode, gap = 30): Moves {
  const m: Moves = new Map();
  const n = boxes.length;
  if (n < 2) return m;
  const minX = Math.min(...boxes.map((b) => b.x));
  const maxR = Math.max(...boxes.map((b) => b.x + b.w));
  const minY = Math.min(...boxes.map((b) => b.y));
  const maxB = Math.max(...boxes.map((b) => b.y + b.h));
  const maxW = Math.max(...boxes.map((b) => b.w));
  const maxH = Math.max(...boxes.map((b) => b.h));
  const put = (b: Box, px: number, py: number) => m.set(b.id, { x: snap(px - b.w / 2), y: snap(py - b.h / 2) });

  if (mode === 'row' || mode === 'column') {
    const s = [...boxes].sort((a, b) => (mode === 'row' ? cx(a) - cx(b) : cy(a) - cy(b)));
    let pos = mode === 'row' ? minX : minY;
    const line = mode === 'row' ? Math.min(...boxes.map(cy)) : Math.min(...boxes.map(cx));
    for (const b of s) {
      if (mode === 'row') m.set(b.id, { x: snap(pos), y: snap(line - b.h / 2) });
      else m.set(b.id, { x: snap(line - b.w / 2), y: snap(pos) });
      pos += (mode === 'row' ? b.w : b.h) + gap;
    }
    return m;
  }
  if (mode === 'grid') {
    const cols = Math.ceil(Math.sqrt(n));
    const s = [...boxes].sort((a, b) => a.y - b.y || a.x - b.x);
    s.forEach((b, i) => m.set(b.id, { x: snap(minX + (i % cols) * (maxW + gap)), y: snap(minY + Math.floor(i / cols) * (maxH + gap)) }));
    return m;
  }

  // 원호·원: 중심 기준 각 장비 중심을 타원 위에. 범위가 좁으면 최소 반지름 확보
  const minR = ((maxW + gap) * n) / (mode === 'circle' ? 2 * Math.PI : Math.PI);
  const rx = Math.max((maxR - minX) / 2 - maxW / 2, minR);
  const midX = (minX + maxR) / 2;
  if (mode === 'circle') {
    const ry = Math.max((maxB - minY) / 2 - maxH / 2, rx * 0.6);
    const midY = (minY + maxB) / 2;
    const s = [...boxes].sort((a, b) => Math.atan2(cy(a) - midY, cx(a) - midX) - Math.atan2(cy(b) - midY, cx(b) - midX));
    // 12시부터 시계 방향
    s.forEach((b, i) => {
      const t = -Math.PI / 2 + (2 * Math.PI * i) / n;
      put(b, midX + rx * Math.cos(t), midY + ry * Math.sin(t));
    });
    return m;
  }
  const up = mode === 'arc-top';
  const ry = Math.max(maxB - minY - maxH, rx * 0.6);
  // 원호의 지름 쪽(평평한 쪽)
  const baseY = up ? minY + maxH / 2 + ry : maxB - maxH / 2 - ry;
  const s = [...boxes].sort((a, b) => cx(a) - cx(b));
  s.forEach((b, i) => {
    // 왼쪽(180°) → 꼭대기 → 오른쪽(360°). 양 끝을 조금 안쪽으로 (n개를 반원에 고르게)
    const t = Math.PI + (Math.PI * (i + 0.5)) / n;
    put(b, midX + rx * Math.cos(t), baseY + (up ? 1 : -1) * ry * Math.sin(t));
  });
  return m;
}
