/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/** 배경 축척 (v1.30): 두 점·PDF 축척, 크기 바꿀 때 따라가기, 축척 막대, 케이블 길이 추정, DXF mm */
import { describe, expect, it } from 'vitest';
import { estimateLengths, fmtMm, mmPerUnitFrom, mmPerUnitFromPaper, rescaleOnResize, scaleBar } from '../src/lib/scale';
import { scaleShapes } from '../src/lib/dxf';
import type { CableEdge, PageBackground } from '../src/types';

const bg: PageBackground = { image: 'data:image/png;base64,', x: 0, y: 0, w: 2000, h: 1000, opacity: 0.6, locked: false };
const cable = (id: string, s: string, t: string, lengthM: number | null = null, lengthEst?: boolean): CableEdge => ({
  id,
  source: s,
  target: t,
  data: { cableNo: id, signal: 'HDMI', cableType: '', connectorA: '', connectorB: '', lengthM, ...(lengthEst ? { lengthEst } : {}), note: '' },
});

describe('축척 정하기', () => {
  it('두 점 + 실제 거리', () => {
    expect(mmPerUnitFrom({ x: 0, y: 0 }, { x: 300, y: 400 }, 10000)).toBe(20); // 500칸 = 10m
    expect(mmPerUnitFrom({ x: 1, y: 1 }, { x: 1, y: 1 }, 1000)).toBeNull();
    expect(mmPerUnitFrom({ x: 0, y: 0 }, { x: 10, y: 0 }, 0)).toBeNull();
  });
  it('PDF 종이 크기 + 도면 축척 1:N', () => {
    // A3 가로 420mm 를 2000칸 너비로 깔고 1:100 → 1칸 = 420*100/2000 = 21mm
    expect(mmPerUnitFromPaper({ ...bg, paperMm: [420, 297] }, 100)).toBe(21);
    expect(mmPerUnitFromPaper(bg, 100)).toBeNull();
  });
  it('배경을 2배로 키우면 1칸이 가리키는 길이는 절반', () => {
    expect(rescaleOnResize({ ...bg, mmPerUnit: 20 }, { w: 4000, h: 2000 })).toEqual({ w: 4000, h: 2000, mmPerUnit: 10 });
    expect(rescaleOnResize({ ...bg, mmPerUnit: 20 }, { x: 5 })).toEqual({ x: 5 });
    expect(rescaleOnResize(bg, { w: 4000 })).toEqual({ w: 4000 });
  });
  it('보기 좋은 길이·축척 막대 (1·2·5 단위)', () => {
    expect(fmtMm(850)).toBe('850mm');
    expect(fmtMm(12430)).toBe('12.4m');
    const s = scaleBar(20, 1); // 1px = 20mm, 120px ≈ 2.4m → 2m
    expect(s.label).toBe('2m');
    expect(s.px).toBe(100);
    expect(scaleBar(20, 0.25).label).toBe('10m');
  });
});

describe('케이블 길이 추정', () => {
  const boxes = [
    { id: 'a', x: 0, y: 0, w: 100, h: 50 },
    { id: 'b', x: 400, y: 300, w: 100, h: 50 },
    { id: 'c', x: 0, y: 500, w: 100, h: 50 },
  ];
  it('가로+세로 거리 × 축척 + 여유, 0.5m 올림. 빈 것과 예전 추정만', () => {
    const edges = [cable('e1', 'a', 'b'), cable('e2', 'a', 'c', 7), cable('e3', 'b', 'c', 3, true), cable('e4', 'a', 'zz')];
    const r = estimateLengths(edges, boxes, 10, { slackM: 1, overwrite: false });
    // a→b: (400+300)칸 × 10mm = 7m + 1m = 8m
    expect(r.edges[0].data).toMatchObject({ lengthM: 8, lengthEst: true });
    expect(r.edges[1].data!.lengthM).toBe(7); // 손으로 적은 길이는 그대로
    // b→c: (400+200) × 10 = 6m + 1 = 7m (예전 추정은 새로)
    expect(r.edges[2].data).toMatchObject({ lengthM: 7, lengthEst: true });
    expect(r.edges[3]).toBe(edges[3]); // 다른 페이지 장비
    expect(r.changed).toBe(2);
  });
  it('덮어쓰기, 올림, 바뀐 것 없으면 0', () => {
    const r = estimateLengths([cable('e2', 'a', 'c', 7)], boxes, 10.3, { slackM: 0.2, overwrite: true });
    // 500칸 × 10.3 = 5.15m + 0.2 = 5.35 → 5.5
    expect(r.edges[0].data!.lengthM).toBe(5.5);
    expect(estimateLengths(r.edges, boxes, 10.3, { slackM: 0.2, overwrite: true }).changed).toBe(0);
  });
});

describe('DXF mm 실척', () => {
  it('도형 좌표·글자 크기·반지름을 배율로', () => {
    const s = scaleShapes(
      [
        { kind: 'poly', pts: [[1, 2], [3, 4]], closed: false, color: '#000', layer: 'WD_CABLE' },
        { kind: 'circle', cx: 1, cy: 1, r: 2, color: '#000', layer: 'WD_NOTE' },
        { kind: 'text', x: 5, y: 5, text: 'A', size: 12, color: '#000', layer: 'WD_DEVICE_TEXT', align: 'left' },
      ],
      20,
    );
    expect(s[0]).toMatchObject({ pts: [[20, 40], [60, 80]] });
    expect(s[1]).toMatchObject({ cx: 20, r: 40 });
    expect(s[2]).toMatchObject({ x: 100, size: 240 });
  });
});

describe('파일에 저장되는 축척', () => {
  it('올바른 축척·종이 크기는 남고, 이상한 값은 버림', async () => {
    const { parseDoc } = await import('../src/lib/doc');
    const doc = (bgx: object) => JSON.stringify({ version: 8, title: 'x', racks: [], zones: [], nodes: [], edges: [], pages: [{ id: 'p', name: '1', bg: { ...bg, image: 'data:image/png;base64,AA', ...bgx } }] });
    expect(parseDoc(doc({ mmPerUnit: 21, paperMm: [420, 297] })).pages[0].bg).toMatchObject({ mmPerUnit: 21, paperMm: [420, 297] });
    const bad = parseDoc(doc({ mmPerUnit: -3, paperMm: [420] })).pages[0].bg!;
    expect('mmPerUnit' in bad || 'paperMm' in bad).toBe(false);
  });
});
