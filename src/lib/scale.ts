/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 축척 (v1.30): 배경 도면 위 두 점 + 실제 거리 → 도면 1칸 = 몇 mm
 * - 축척 막대, 케이블 길이 추정(장비 사이 가로+세로 거리 + 여유), 배경 크기 바꿀 때 축척 따라가기
 */
import type { CableEdge, PageBackground } from '../types';

export type XY = { x: number; y: number };

export const dist = (a: XY, b: XY) => Math.hypot(b.x - a.x, b.y - a.y);

/** 두 점(도면 좌표)과 실제 거리(mm) → 1칸 = mm */
export function mmPerUnitFrom(a: XY, b: XY, realMm: number) {
  const d = dist(a, b);
  if (!(d > 0) || !(realMm > 0)) return null;
  return realMm / d;
}

/** PDF 종이 크기와 도면 축척 1:N → 1칸 = mm (배경 너비 기준) */
export function mmPerUnitFromPaper(bg: Pick<PageBackground, 'w' | 'paperMm'>, n: number) {
  if (!bg.paperMm || !(n > 0) || !(bg.w > 0)) return null;
  return (bg.paperMm[0] * n) / bg.w;
}

/** 배경 너비가 바뀌면 축척도 같은 비율로 (그림이 커지면 1칸이 가리키는 실제 길이는 짧아짐) */
export function rescaleOnResize(bg: PageBackground, patch: Partial<PageBackground>): Partial<PageBackground> {
  if (!bg.mmPerUnit || patch.w == null || patch.w === bg.w || !(patch.w > 0)) return patch;
  return { ...patch, mmPerUnit: (bg.mmPerUnit * bg.w) / patch.w };
}

/** 사람이 읽기 좋은 길이 (mm → "850mm" / "12.4m") */
export function fmtMm(mm: number) {
  if (mm < 1000) return `${Math.round(mm)}mm`;
  const m = mm / 1000;
  return `${m >= 100 ? Math.round(m) : Math.round(m * 10) / 10}m`;
}

/** 축척 막대: 화면에서 targetPx 쯤 되는 1·2·5 단위 길이 */
export function scaleBar(mmPerUnit: number, zoom: number, targetPx = 120) {
  const mmPerPx = mmPerUnit / zoom;
  const want = mmPerPx * targetPx;
  const p = Math.pow(10, Math.floor(Math.log10(want)));
  const nice = [1, 2, 5, 10].map((k) => k * p).reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a));
  return { px: nice / mmPerPx, label: fmtMm(nice) };
}

export interface NodeBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * 케이블 길이 추정: 두 장비 가운데 사이 가로+세로 거리(벽·천장 따라 꺾여 가는 배선) × 축척 + 여유, 0.5m 단위 올림
 * - 같은 페이지 두 장비가 다 있을 때만. overwrite=false 면 길이가 빈 케이블만
 */
export function estimateLengths(edges: CableEdge[], boxes: NodeBox[], mmPerUnit: number, opt: { slackM: number; overwrite: boolean }) {
  const by = new Map(boxes.map((b) => [b.id, b]));
  let changed = 0;
  const next = edges.map((e) => {
    const a = by.get(e.source), b = by.get(e.target);
    if (!a || !b || !e.data) return e;
    if (!opt.overwrite && e.data.lengthM != null && !e.data.lengthEst) return e;
    const units = Math.abs(a.x + a.w / 2 - (b.x + b.w / 2)) + Math.abs(a.y + a.h / 2 - (b.y + b.h / 2));
    const m = Math.ceil(((units * mmPerUnit) / 1000 + Math.max(0, opt.slackM)) * 2) / 2;
    if (e.data.lengthM === m && e.data.lengthEst) return e;
    changed++;
    return { ...e, data: { ...e.data, lengthM: m, lengthEst: true } };
  });
  return { edges: next, changed };
}
