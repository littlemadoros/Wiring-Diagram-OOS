/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/** DXF 내보내기 (v1.29): 경로 펴기, 변환, 색, R12 쓰기 */
import { describe, expect, it } from 'vitest';
import { apply, dxfText, parseColor, parseTransform, pathToPolys, toAci, writeDxf, type Shape } from '../src/lib/dxf';

describe('경로 → 꺾은선', () => {
  it('M/L/H/V/Z, 상대 좌표, 여러 조각', () => {
    const p = pathToPolys('M0 0 L10 0 H20 V10 Z m5 5 l5 0');
    expect(p).toHaveLength(2);
    expect(p[0]).toEqual({ pts: [[0, 0], [10, 0], [20, 0], [20, 10], [0, 0]], closed: true });
    expect(p[1].pts).toEqual([[5, 5], [10, 5]]);
  });
  it('곡선(Q·C·A)은 잘게 나누고 끝점이 정확', () => {
    const q = pathToPolys('M0,0 Q 5,10 10,0')[0].pts;
    expect(q.length).toBeGreaterThan(8);
    expect(q.at(-1)).toEqual([10, 0]);
    const c = pathToPolys('M0 0C0 10 10 10 10 0')[0].pts.at(-1)!;
    expect(c[0]).toBeCloseTo(10);
    const a = pathToPolys('M0 0 A5 5 0 0 1 10 0')[0].pts;
    expect(a.at(-1)![0]).toBeCloseTo(10);
    expect(Math.min(...a.map((x) => x[1]))).toBeCloseTo(-5, 0); // 위로 볼록 (y 아래가 +)
  });
  it('React Flow smoothstep 경로 (L 사이 Q 모서리)', () => {
    const d = 'M 100,50L 135,50Q 140,50 140,55L 140,95Q 140,100 145,100L 180,100';
    const p = pathToPolys(d)[0].pts;
    expect(p[0]).toEqual([100, 50]);
    expect(p.at(-1)).toEqual([180, 100]);
  });
});

describe('변환·색', () => {
  it('translate·scale·matrix', () => {
    expect(apply(parseTransform('translate(10, 20) scale(2)'), [1, 1])).toEqual([12, 22]);
    expect(apply(parseTransform('matrix(1 0 0 1 5 6)'), [0, 0])).toEqual([5, 6]);
    const r = apply(parseTransform('rotate(90)'), [1, 0]);
    expect(r[0]).toBeCloseTo(0);
    expect(r[1]).toBeCloseTo(1);
  });
  it('CSS 색 읽기와 ACI: 검정·흰색은 7, 원색은 그 색', () => {
    expect(parseColor('rgb(37, 99, 235)')).toEqual([37, 99, 235]);
    expect(parseColor('rgba(0, 0, 0, 0)')).toBeNull();
    expect(parseColor('#fff')).toEqual([255, 255, 255]);
    expect(toAci('#000')).toBe(7);
    expect(toAci('rgb(255,255,255)')).toBe(7);
    expect(toAci('#ff0000')).toBe(1);
    expect(toAci('#0000ff')).toBe(5);
    expect(toAci('#16a34a')).not.toBe(7);
  });
});

describe('DXF R12 쓰기', () => {
  const shapes: Shape[] = [
    { kind: 'poly', pts: [[0, 0], [100, 0], [100, 50], [0, 50]], closed: true, color: '#0f172a', layer: 'WD_DEVICE' },
    { kind: 'poly', pts: [[100, 25], [200, 25]], closed: false, color: '#2563eb', layer: 'WD_CABLE', dashed: true },
    { kind: 'circle', cx: 10, cy: 10, r: 3, color: '#16a34a', layer: 'WD_NOTE' },
    { kind: 'text', x: 5, y: 20, text: '미디어 플레이어 A', size: 12, color: '#000', layer: 'WD_DEVICE_TEXT', align: 'left' },
    { kind: 'text', x: 150, y: 20, text: 'C-001 · 2m', size: 10, color: '#2563eb', layer: 'WD_CABLE_LABEL', align: 'center' },
  ];
  const dxf = writeDxf(shapes);
  const pairs = (() => {
    const l = dxf.split('\r\n');
    const p: [number, string][] = [];
    for (let i = 0; i + 1 < l.length; i += 2) p.push([Number(l[i]), l[i + 1]]);
    return p;
  })();
  it('구조: HEADER(AC1009)·TABLES·ENTITIES·EOF, 쓴 레이어만, 점선', () => {
    expect(pairs[0]).toEqual([0, 'SECTION']);
    expect(dxf).toContain('\r\n  1\r\nAC1009\r\n');
    expect(pairs.at(-1)).toEqual([0, 'EOF']);
    const layers = pairs.filter(([c], i) => c === 2 && pairs[i - 1]?.[1] === 'LAYER').map(([, v]) => v);
    expect(layers).toEqual(['0', 'WD_DEVICE', 'WD_DEVICE_TEXT', 'WD_CABLE', 'WD_CABLE_LABEL', 'WD_NOTE']);
    expect(pairs.filter(([c, v]) => c === 6 && v === 'DASHED')).toHaveLength(1);
  });
  it('y 뒤집기, 닫힌 꺾은선, 2점은 LINE', () => {
    expect(pairs.filter(([c, v]) => c === 0 && v === 'POLYLINE')).toHaveLength(1);
    expect(pairs.filter(([c, v]) => c === 0 && v === 'VERTEX')).toHaveLength(4);
    const li = pairs.findIndex(([c, v]) => c === 0 && v === 'LINE');
    const line = pairs.slice(li, li + 12);
    expect(line).toContainEqual([20, '-25']);
    expect(line).toContainEqual([11, '200']);
  });
  it('한글은 \\U+XXXX, 가운데 정렬은 72=1 + 맞춤점', () => {
    expect(dxfText('미디어 A')).toBe('\\U+BBF8\\U+B514\\U+C5B4 A');
    expect(dxf).toContain('\\U+BBF8\\U+B514\\U+C5B4 \\U+D50C');
    const ti = pairs.findIndex(([c, v]) => c === 1 && v.startsWith('C-001'));
    expect(pairs.slice(ti, ti + 6)).toContainEqual([72, '1']);
    expect(dxfText('C-001 · 2m')).toBe('C-001 \\U+00B7 2m');
  });
});
