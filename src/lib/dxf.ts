/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * DXF(AutoCAD) 내보내기 (v1.29)
 * - 화면 도면 → SVG(buildSvg) → 단순 도형(선·원·글자) → DXF R12 (AutoCAD·BricsCAD·LibreCAD·DraftSight 모두 읽음)
 * - 좌표: 1 단위 = 도면 1칸(화면 1px, 확대 100% 기준). DXF는 y가 위로 → 뒤집어 씀
 * - 한글은 \U+XXXX 로 (R12 TEXT), 글꼴은 맑은 고딕(malgun.ttf) 스타일 — 없는 PC는 CAD가 대체 글꼴
 * - 레이어: WD_DEVICE(장비 테두리) / WD_DEVICE_TEXT / WD_CABLE(케이블) / WD_CABLE_LABEL / WD_NOTE(구역·주석)
 * - 사진(실물 사진·배경)은 넣지 않음 (DXF R12 는 그림을 담지 못함)
 */

export type Pt = [number, number];
export type Shape =
  | { kind: 'poly'; pts: Pt[]; closed: boolean; color: string; layer: string; dashed?: boolean }
  | { kind: 'circle'; cx: number; cy: number; r: number; color: string; layer: string; dashed?: boolean }
  | { kind: 'text'; x: number; y: number; text: string; size: number; color: string; layer: string; align: 'left' | 'center' | 'right' };

export const DXF_LAYERS = ['WD_DEVICE', 'WD_DEVICE_TEXT', 'WD_CABLE', 'WD_CABLE_LABEL', 'WD_NOTE'] as const;

// ── 2D 변환 행렬 [a b c d e f] (SVG 와 같음: x' = a x + c y + e, y' = b x + d y + f) ──
export type Mat = [number, number, number, number, number, number];
export const IDENT: Mat = [1, 0, 0, 1, 0, 0];
export const mul = (m: Mat, n: Mat): Mat => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
export const apply = (m: Mat, [x, y]: Pt): Pt => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
/** 확대 비율 (글자 크기·원 반지름용) */
export const scaleOf = (m: Mat) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1;

/** transform 속성 → 행렬 (translate·scale·rotate·matrix·skew 일부) */
export function parseTransform(s: string | null | undefined): Mat {
  let m: Mat = IDENT;
  if (!s) return m;
  for (const [, fn, args] of s.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const a = args.split(/[\s,]+/).filter(Boolean).map(Number);
    let n: Mat = IDENT;
    if (fn === 'translate') n = [1, 0, 0, 1, a[0] || 0, a[1] || 0];
    else if (fn === 'scale') n = [a[0] ?? 1, 0, 0, a[1] ?? a[0] ?? 1, 0, 0];
    else if (fn === 'matrix' && a.length === 6) n = a as Mat;
    else if (fn === 'rotate') {
      const r = ((a[0] || 0) * Math.PI) / 180;
      const [cx, cy] = [a[1] || 0, a[2] || 0];
      n = mul(mul([1, 0, 0, 1, cx, cy], [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]), [1, 0, 0, 1, -cx, -cy]);
    } else if (fn === 'skewX') n = [1, 0, Math.tan(((a[0] || 0) * Math.PI) / 180), 1, 0, 0];
    else if (fn === 'skewY') n = [1, Math.tan(((a[0] || 0) * Math.PI) / 180), 0, 1, 0, 0];
    m = mul(m, n);
  }
  return m;
}

// ── 경로(d) → 꺾은선들 (곡선은 잘게 나눔) ──
const SEG = 12;

/** SVG 타원호 → 점들 (끝점 표기 → 중심 표기, SVG 명세 F.6) */
function arcPoints(x1: number, y1: number, rx: number, ry: number, phiDeg: number, large: boolean, sweep: boolean, x2: number, y2: number): Pt[] {
  if (rx === 0 || ry === 0) return [[x2, y2]];
  const phi = (phiDeg * Math.PI) / 180;
  const cos = Math.cos(phi), sin = Math.sin(phi);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  const xp = cos * dx + sin * dy, yp = -sin * dx + cos * dy;
  rx = Math.abs(rx); ry = Math.abs(ry);
  const lam = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
  const num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp;
  const den = rx * rx * yp * yp + ry * ry * xp * xp;
  const co = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
  const cxp = (co * rx * yp) / ry, cyp = (-co * ry * xp) / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2, cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
  const ang = (ux: number, uy: number, vx: number, vy: number) => {
    const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    return a;
  };
  const t1 = ang(1, 0, (xp - cxp) / rx, (yp - cyp) / ry);
  let dt = ang((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
  if (!sweep && dt > 0) dt -= 2 * Math.PI;
  if (sweep && dt < 0) dt += 2 * Math.PI;
  const n = Math.max(4, Math.ceil((Math.abs(dt) / (Math.PI / 2)) * SEG / 2));
  const pts: Pt[] = [];
  for (let i = 1; i <= n; i++) {
    const t = t1 + (dt * i) / n;
    pts.push([cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin, cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos]);
  }
  return pts;
}

/** 경로 d → 꺾은선 목록 ({pts, closed}) */
export function pathToPolys(d: string): { pts: Pt[]; closed: boolean }[] {
  const toks = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? [];
  const out: { pts: Pt[]; closed: boolean }[] = [];
  let cur: Pt[] = [];
  let x = 0, y = 0, sx = 0, sy = 0;
  let lastCtrl: Pt | null = null;
  let lastCmd = '';
  let i = 0;
  const nums = (k: number) => {
    const r: number[] = [];
    for (let j = 0; j < k; j++) r.push(Number(toks[i++]));
    return r;
  };
  const isNum = () => i < toks.length && !/^[a-zA-Z]$/.test(toks[i]);
  const flush = (closed = false) => {
    if (cur.length > 1) out.push({ pts: cur, closed });
    cur = [];
  };
  let cmd = '';
  while (i < toks.length) {
    if (/^[a-zA-Z]$/.test(toks[i])) cmd = toks[i++];
    else if (!cmd) { i++; continue; }
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();
    if (C === 'Z') {
      if (cur.length) cur.push([sx, sy]);
      flush(true);
      x = sx; y = sy;
      lastCtrl = null; lastCmd = 'Z';
      cmd = '';
      cur = [[x, y]];
      continue;
    }
    if (!isNum()) { cmd = ''; continue; }
    if (C === 'M') {
      const [a, b] = nums(2);
      flush();
      x = rel ? x + a : a; y = rel ? y + b : b; sx = x; sy = y;
      cur = [[x, y]];
      cmd = rel ? 'l' : 'L'; // 이어지는 좌표는 선
      lastCtrl = null;
    } else if (C === 'L') {
      const [a, b] = nums(2);
      x = rel ? x + a : a; y = rel ? y + b : b;
      cur.push([x, y]); lastCtrl = null;
    } else if (C === 'H') {
      const [a] = nums(1);
      x = rel ? x + a : a; cur.push([x, y]); lastCtrl = null;
    } else if (C === 'V') {
      const [a] = nums(1);
      y = rel ? y + a : a; cur.push([x, y]); lastCtrl = null;
    } else if (C === 'C' || C === 'S') {
      let c1: Pt;
      if (C === 'C') { const [a, b] = nums(2); c1 = rel ? [x + a, y + b] : [a, b]; }
      else c1 = lastCtrl && /[CS]/i.test(lastCmd) ? [2 * x - lastCtrl[0], 2 * y - lastCtrl[1]] : [x, y];
      const [c, e, f, g] = nums(4);
      const c2: Pt = rel ? [x + c, y + e] : [c, e];
      const p: Pt = rel ? [x + f, y + g] : [f, g];
      for (let k = 1; k <= SEG; k++) {
        const t = k / SEG, u = 1 - t;
        cur.push([u * u * u * x + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p[0], u * u * u * y + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p[1]]);
      }
      lastCtrl = c2; [x, y] = p;
    } else if (C === 'Q' || C === 'T') {
      let c1: Pt;
      if (C === 'Q') { const [a, b] = nums(2); c1 = rel ? [x + a, y + b] : [a, b]; }
      else c1 = lastCtrl && /[QT]/i.test(lastCmd) ? [2 * x - lastCtrl[0], 2 * y - lastCtrl[1]] : [x, y];
      const [f, g] = nums(2);
      const p: Pt = rel ? [x + f, y + g] : [f, g];
      for (let k = 1; k <= SEG; k++) {
        const t = k / SEG, u = 1 - t;
        cur.push([u * u * x + 2 * u * t * c1[0] + t * t * p[0], u * u * y + 2 * u * t * c1[1] + t * t * p[1]]);
      }
      lastCtrl = c1; [x, y] = p;
    } else if (C === 'A') {
      const [rx, ry, rot, la, sw, f, g] = nums(7);
      const p: Pt = rel ? [x + f, y + g] : [f, g];
      cur.push(...arcPoints(x, y, rx, ry, rot, !!la, !!sw, p[0], p[1]));
      [x, y] = p; lastCtrl = null;
    } else {
      i++; // 모르는 명령
    }
    lastCmd = cmd;
  }
  flush();
  // 점이 하나뿐인 조각(M 다음 바로 Z 등)은 버림, 같은 점 연속은 하나로
  return out
    .map((p) => ({ ...p, pts: p.pts.filter((q, k) => k === 0 || Math.abs(q[0] - p.pts[k - 1][0]) > 1e-6 || Math.abs(q[1] - p.pts[k - 1][1]) > 1e-6) }))
    .filter((p) => p.pts.length > 1);
}

/** 둥근 사각형도 곧은 사각형으로 (CAD에서 다루기 쉽게) */
export const rectPts = (x: number, y: number, w: number, h: number): Pt[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

// ── 색: CSS 색 → AutoCAD 색 번호(ACI) ──
export function parseColor(c: string | null | undefined): [number, number, number] | null {
  if (!c) return null;
  const s = c.trim().toLowerCase();
  if (s === 'none' || s === 'transparent') return null;
  let m = s.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/);
  if (m) {
    if (m[4] !== undefined && parseFloat(m[4]) === 0) return null;
    return [+m[1], +m[2], +m[3]];
  }
  m = s.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    const h = m[1];
    if (h.length === 3 || h.length === 4) return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const named: Record<string, [number, number, number]> = { black: [0, 0, 0], white: [255, 255, 255], red: [255, 0, 0], green: [0, 128, 0], blue: [0, 0, 255], gray: [128, 128, 128], grey: [128, 128, 128], orange: [255, 165, 0], yellow: [255, 255, 0] };
  return named[s] ?? null;
}

/** ACI 1~255 표준 색표 (근사) */
const ACI: [number, number, number][] = (() => {
  const t: [number, number, number][] = [];
  t[1] = [255, 0, 0]; t[2] = [255, 255, 0]; t[3] = [0, 255, 0]; t[4] = [0, 255, 255]; t[5] = [0, 0, 255]; t[6] = [255, 0, 255]; t[7] = [255, 255, 255]; t[8] = [128, 128, 128]; t[9] = [192, 192, 192];
  const hsv = (h: number, s: number, v: number): [number, number, number] => {
    const f = (n: number) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
    return [Math.round(f(5) * 255), Math.round(f(3) * 255), Math.round(f(1) * 255)];
  };
  const vals = [1, 0.65, 0.5, 0.3, 0.15];
  for (let hi = 0; hi < 24; hi++)
    for (let j = 0; j < 5; j++) {
      t[10 + hi * 10 + j * 2] = hsv(hi * 15, 1, vals[j]);
      t[11 + hi * 10 + j * 2] = hsv(hi * 15, 0.5, vals[j]);
    }
  [51, 91, 132, 173, 214, 255].forEach((g, k) => (t[250 + k] = [g, g, g]));
  return t;
})();

/** 가장 가까운 ACI. 검정·흰색에 가까우면 7 (CAD 배경에 따라 검정/흰색으로 보임) */
export function toAci(c: string | null | undefined): number {
  const rgb = parseColor(c);
  if (!rgb) return 7;
  const [r, g, b] = rgb;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  if (max - min < 24 && (max < 70 || min > 225)) return 7;
  let best = 7, bd = Infinity;
  for (let i = 1; i < ACI.length; i++) {
    if (i === 7 || !ACI[i]) continue;
    const [R, G, B] = ACI[i];
    const d = (R - r) ** 2 * 0.3 + (G - g) ** 2 * 0.59 + (B - b) ** 2 * 0.11;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

// ── DXF R12 쓰기 ──
const f = (n: number) => (Math.round(n * 1000) / 1000).toString();

/** 글자: ASCII 밖은 \U+XXXX (AutoCAD 유니코드 표기) */
export function dxfText(s: string) {
  let out = '';
  for (const ch of s.replace(/[\r\n]+/g, ' ')) {
    const cp = ch.codePointAt(0)!;
    if (cp < 0x80) out += ch === '\\' ? '\\\\' : ch;
    else if (cp <= 0xffff) out += `\\U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
    else out += '?';
  }
  return out;
}

/** 도형 전체를 배율로 (축척이 있으면 1칸 → mm) */
export function scaleShapes(shapes: Shape[], k: number): Shape[] {
  if (!(k > 0) || k === 1) return shapes;
  return shapes.map((s) =>
    s.kind === 'poly'
      ? { ...s, pts: s.pts.map(([x, y]) => [x * k, y * k] as Pt) }
      : s.kind === 'circle'
        ? { ...s, cx: s.cx * k, cy: s.cy * k, r: s.r * k }
        : { ...s, x: s.x * k, y: s.y * k, size: s.size * k },
  );
}

export interface DxfOptions {
  /** 글꼴 파일 (STYLE) — 한글이 보이는 TrueType */
  font?: string;
  /** 점선 한 마디 길이 (단위) — mm 실척이면 크게 */
  dashLen?: number;
}

/** 도형 → DXF 글 (CRLF). 레이어는 쓴 것만, 점선은 DASHED 선 종류 */
export function writeDxf(shapes: Shape[], opt: DxfOptions = {}): string {
  const L: (string | number)[] = [];
  const g = (code: number, v: string | number) => L.push(code, v);
  const Y = (y: number) => -y;
  // 범위
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const ext = (x: number, y: number) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, Y(y)); y1 = Math.max(y1, Y(y)); };
  for (const s of shapes) {
    if (s.kind === 'poly') s.pts.forEach(([x, y]) => ext(x, y));
    else if (s.kind === 'circle') { ext(s.cx - s.r, s.cy - s.r); ext(s.cx + s.r, s.cy + s.r); }
    else ext(s.x, s.y);
  }
  if (!Number.isFinite(x0)) { x0 = y0 = 0; x1 = y1 = 100; }

  g(0, 'SECTION'); g(2, 'HEADER');
  g(9, '$ACADVER'); g(1, 'AC1009');
  g(9, '$DWGCODEPAGE'); g(3, 'ANSI_1252');
  g(9, '$INSBASE'); g(10, 0); g(20, 0); g(30, 0);
  g(9, '$EXTMIN'); g(10, f(x0)); g(20, f(y0)); g(30, 0);
  g(9, '$EXTMAX'); g(10, f(x1)); g(20, f(y1)); g(30, 0);
  g(9, '$LTSCALE'); g(40, 1);
  g(0, 'ENDSEC');

  const layers = DXF_LAYERS.filter((l) => shapes.some((s) => s.layer === l));
  const layerColor: Record<string, number> = { WD_DEVICE: 7, WD_DEVICE_TEXT: 7, WD_CABLE: 5, WD_CABLE_LABEL: 7, WD_NOTE: 8 };
  g(0, 'SECTION'); g(2, 'TABLES');
  g(0, 'TABLE'); g(2, 'LTYPE'); g(70, 2);
  g(0, 'LTYPE'); g(2, 'CONTINUOUS'); g(70, 0); g(3, 'Solid line'); g(72, 65); g(73, 0); g(40, 0);
  { const dl = opt.dashLen ?? 6; g(0, 'LTYPE'); g(2, 'DASHED'); g(70, 0); g(3, '__ __ __'); g(72, 65); g(73, 2); g(40, dl); g(49, (dl * 2) / 3); g(49, -dl / 3); }
  g(0, 'ENDTAB');
  g(0, 'TABLE'); g(2, 'LAYER'); g(70, layers.length + 1);
  g(0, 'LAYER'); g(2, '0'); g(70, 0); g(62, 7); g(6, 'CONTINUOUS');
  for (const l of layers) { g(0, 'LAYER'); g(2, l); g(70, 0); g(62, layerColor[l] ?? 7); g(6, 'CONTINUOUS'); }
  g(0, 'ENDTAB');
  g(0, 'TABLE'); g(2, 'STYLE'); g(70, 2);
  g(0, 'STYLE'); g(2, 'STANDARD'); g(70, 0); g(40, 0); g(41, 1); g(50, 0); g(71, 0); g(42, 2.5); g(3, 'txt'); g(4, '');
  g(0, 'STYLE'); g(2, 'WD'); g(70, 0); g(40, 0); g(41, 1); g(50, 0); g(71, 0); g(42, 2.5); g(3, opt.font ?? 'malgun.ttf'); g(4, '');
  g(0, 'ENDTAB');
  g(0, 'ENDSEC');

  g(0, 'SECTION'); g(2, 'ENTITIES');
  for (const s of shapes) {
    const aci = toAci(s.color);
    if (s.kind === 'poly') {
      if (s.pts.length === 2 && !s.closed) {
        g(0, 'LINE'); g(8, s.layer); g(62, aci); if (s.dashed) g(6, 'DASHED');
        g(10, f(s.pts[0][0])); g(20, f(Y(s.pts[0][1]))); g(30, 0); g(11, f(s.pts[1][0])); g(21, f(Y(s.pts[1][1]))); g(31, 0);
        continue;
      }
      g(0, 'POLYLINE'); g(8, s.layer); g(62, aci); if (s.dashed) g(6, 'DASHED');
      g(66, 1); g(10, 0); g(20, 0); g(30, 0); g(70, s.closed ? 1 : 0);
      for (const [x, y] of s.pts) { g(0, 'VERTEX'); g(8, s.layer); g(10, f(x)); g(20, f(Y(y))); g(30, 0); }
      g(0, 'SEQEND'); g(8, s.layer);
    } else if (s.kind === 'circle') {
      g(0, 'CIRCLE'); g(8, s.layer); g(62, aci); if (s.dashed) g(6, 'DASHED');
      g(10, f(s.cx)); g(20, f(Y(s.cy))); g(30, 0); g(40, f(s.r));
    } else {
      const text = dxfText(s.text.trim());
      if (!text) continue;
      g(0, 'TEXT'); g(8, s.layer); g(62, aci); g(7, 'WD');
      g(10, f(s.x)); g(20, f(Y(s.y))); g(30, 0);
      g(40, f(Math.max(0.5, s.size * 0.72)));
      g(1, text);
      if (s.align !== 'left') { g(72, s.align === 'center' ? 1 : 2); g(11, f(s.x)); g(21, f(Y(s.y))); g(31, 0); }
    }
  }
  g(0, 'ENDSEC');
  g(0, 'EOF');
  const lines: string[] = [];
  for (let k = 0; k < L.length; k += 2) lines.push(String(L[k]).padStart(3, ' '), String(L[k + 1]));
  return lines.join('\r\n') + '\r\n';
}
