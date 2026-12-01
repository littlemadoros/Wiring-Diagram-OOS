/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * buildSvg 가 만든 SVG → DXF 도형 (화면 쪽: DOMParser 로 읽은 SVG 문서를 걸어 다님)
 * - <g class="cable"> 안: 선 → WD_CABLE, 글자·글자 상자 → WD_CABLE_LABEL
 * - <g class="device"> 안: 상자·선 → WD_DEVICE, 글자 → WD_DEVICE_TEXT, 안에 든 <svg>(주석 도형·기호) → WD_NOTE
 * - 사진(<image>)은 세기만 함 (DXF 에 넣지 않음)
 */
import { apply, IDENT, mul, parseColor, parseTransform, pathToPolys, rectPts, scaleOf, type Mat, type Pt, type Shape } from './dxf';

interface Ctx {
  m: Mat;
  group: 'cable' | 'device' | 'note' | 'none';
  stroke: string | null;
  fill: string | null;
  color: string;
  fontSize: number;
  anchor: string;
  dash: boolean;
}

const nearWhite = (c: string | null) => {
  const rgb = parseColor(c);
  return !rgb || Math.min(...rgb) > 235;
};
const numAttr = (el: Element, n: string, d = 0) => {
  const v = el.getAttribute(n);
  if (v == null || v.includes('%')) return d;
  const x = parseFloat(v);
  return Number.isFinite(x) ? x : d;
};

/** style="a:b; …" 와 속성 둘 다 */
function prop(el: Element, name: string): string | null {
  const st = el.getAttribute('style');
  if (st) {
    const m = st.match(new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`));
    if (m) return m[1].trim();
  }
  return el.getAttribute(name);
}

export function svgToShapes(svg: Element): { shapes: Shape[]; images: number } {
  const shapes: Shape[] = [];
  let images = 0;

  const layerFor = (c: Ctx, kind: 'line' | 'text') =>
    c.group === 'cable' ? (kind === 'line' ? 'WD_CABLE' : 'WD_CABLE_LABEL') : c.group === 'note' ? 'WD_NOTE' : kind === 'line' ? 'WD_DEVICE' : 'WD_DEVICE_TEXT';

  const resolve = (v: string | null, c: Ctx) => (v === 'currentColor' ? c.color : v);

  /** 선 색: 테두리가 없고 채우기만 있으면(아이콘·머리띠) 채우기 색으로 윤곽 */
  const lineColor = (c: Ctx): string | null => {
    if (c.stroke && c.stroke !== 'none' && parseColor(c.stroke)) return c.stroke;
    if (c.fill && c.fill !== 'none' && !nearWhite(c.fill)) return c.fill;
    return null;
  };

  const addPoly = (pts: Pt[], closed: boolean, c: Ctx) => {
    const col = lineColor(c);
    if (!col || pts.length < 2) return;
    shapes.push({ kind: 'poly', pts: pts.map((p) => apply(c.m, p)), closed, color: col, layer: layerFor(c, 'line'), dashed: c.dash || undefined });
  };

  const walk = (el: Element, parent: Ctx, top = false) => {
    const tag = el.tagName.toLowerCase();
    if (['defs', 'filter', 'clippath', 'mask', 'style', 'title', 'desc', 'lineargradient', 'radialgradient', 'pattern', 'symbol', 'marker'].includes(tag)) return;
    const cls = el.getAttribute('class') ?? '';
    const c: Ctx = { ...parent };
    if (tag === 'g' && /\bcable\b/.test(cls)) c.group = 'cable';
    else if (tag === 'g' && /\bdevice\b/.test(cls)) c.group = 'device';
    // 겉모양 물려받기
    const stroke = resolve(prop(el, 'stroke'), c);
    const fill = resolve(prop(el, 'fill'), c);
    const color = prop(el, 'color');
    if (color) c.color = color;
    if (stroke != null) c.stroke = stroke;
    if (fill != null) c.fill = fill;
    const fs = prop(el, 'font-size');
    if (fs) c.fontSize = parseFloat(fs) || c.fontSize;
    const an = prop(el, 'text-anchor');
    if (an) c.anchor = an;
    const da = prop(el, 'stroke-dasharray');
    if (da != null) c.dash = da !== 'none' && da !== '0' && !!da.trim();
    const op = prop(el, 'display');
    if (op === 'none' || prop(el, 'visibility') === 'hidden') return;
    c.m = mul(c.m, parseTransform(el.getAttribute('transform')));

    if (tag === 'svg' && !top) {
      // 안에 든 svg: x,y,width,height + viewBox
      const x = numAttr(el, 'x'), y = numAttr(el, 'y'), w = numAttr(el, 'width'), h = numAttr(el, 'height');
      let inner: Mat = [1, 0, 0, 1, x, y];
      const vb = el.getAttribute('viewBox')?.split(/[\s,]+/).map(Number);
      if (vb && vb.length === 4 && vb[2] > 0 && vb[3] > 0 && w > 0 && h > 0) {
        const par = el.getAttribute('preserveAspectRatio') ?? 'xMidYMid meet';
        let sx = w / vb[2], sy = h / vb[3];
        let tx = 0, ty = 0;
        if (!par.startsWith('none')) {
          const s = par.includes('slice') ? Math.max(sx, sy) : Math.min(sx, sy);
          sx = sy = s;
          if (/xMid/.test(par)) tx = (w - vb[2] * s) / 2;
          else if (/xMax/.test(par)) tx = w - vb[2] * s;
          if (/YMid/.test(par)) ty = (h - vb[3] * s) / 2;
          else if (/YMax/.test(par)) ty = h - vb[3] * s;
        }
        inner = mul(inner, [sx, 0, 0, sy, tx - vb[0] * sx, ty - vb[1] * sy]);
      }
      c.m = mul(c.m, inner);
      if (c.group !== 'cable') c.group = 'note';
      for (const ch of Array.from(el.children)) walk(ch, c);
      return;
    }
    switch (tag) {
      case 'rect': {
        const w = el.getAttribute('width') ?? '', h = el.getAttribute('height') ?? '';
        if (w.includes('%') || h.includes('%')) return; // 바탕
        addPoly(rectPts(numAttr(el, 'x'), numAttr(el, 'y'), numAttr(el, 'width'), numAttr(el, 'height')), true, c);
        return;
      }
      case 'line':
        addPoly([[numAttr(el, 'x1'), numAttr(el, 'y1')], [numAttr(el, 'x2'), numAttr(el, 'y2')]], false, c);
        return;
      case 'polyline':
      case 'polygon': {
        const n = (el.getAttribute('points') ?? '').split(/[\s,]+/).filter(Boolean).map(Number);
        const pts: Pt[] = [];
        for (let i = 0; i + 1 < n.length; i += 2) pts.push([n[i], n[i + 1]]);
        addPoly(pts, tag === 'polygon', c);
        return;
      }
      case 'circle':
      case 'ellipse': {
        const cx = numAttr(el, 'cx'), cy = numAttr(el, 'cy');
        const rx = tag === 'circle' ? numAttr(el, 'r') : numAttr(el, 'rx');
        const ry = tag === 'circle' ? rx : numAttr(el, 'ry');
        const col = lineColor(c);
        if (!col || rx <= 0 || ry <= 0) return;
        const m = c.m;
        const uniform = Math.abs(m[1]) < 1e-9 && Math.abs(m[2]) < 1e-9 && Math.abs(Math.abs(m[0]) - Math.abs(m[3])) < 1e-9 && rx === ry;
        if (uniform) {
          const [X, Y] = apply(m, [cx, cy]);
          shapes.push({ kind: 'circle', cx: X, cy: Y, r: rx * Math.abs(m[0]), color: col, layer: layerFor(c, 'line'), dashed: c.dash || undefined });
        } else {
          const pts: Pt[] = [];
          for (let k = 0; k < 32; k++) pts.push([cx + rx * Math.cos((k / 32) * 2 * Math.PI), cy + ry * Math.sin((k / 32) * 2 * Math.PI)]);
          addPoly(pts, true, c);
        }
        return;
      }
      case 'path':
        for (const p of pathToPolys(el.getAttribute('d') ?? '')) addPoly(p.pts, p.closed, c);
        return;
      case 'text': {
        const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
        if (!text) return;
        const size = c.fontSize;
        let y = numAttr(el, 'y');
        const dy = el.getAttribute('dy');
        if (dy) y += dy.endsWith('em') ? parseFloat(dy) * size : parseFloat(dy) || 0;
        const [X, Y] = apply(c.m, [numAttr(el, 'x'), y]);
        const col = c.fill && c.fill !== 'none' ? c.fill : c.color;
        shapes.push({ kind: 'text', x: X, y: Y, text, size: size * scaleOf(c.m), color: nearWhite(col) ? '#000000' : col, layer: layerFor(c, 'text'), align: c.anchor === 'middle' ? 'center' : c.anchor === 'end' ? 'right' : 'left' });
        return;
      }
      case 'image':
        images++;
        return;
      default:
        for (const ch of Array.from(el.children)) walk(ch, c);
    }
  };

  walk(svg, { m: IDENT, group: 'none', stroke: null, fill: null, color: '#000000', fontSize: 12, anchor: 'start', dash: false }, true);
  return { shapes, images };
}
