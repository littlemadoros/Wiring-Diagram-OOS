/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 벡터 SVG 내보내기.
 * 화면에 그려진 장비(HTML)를 실제 SVG 도형(rect, text)으로 옮기고,
 * 케이블은 React Flow가 그린 SVG 경로를 그대로 복사합니다.
 * → Illustrator, Inkscape, 웹 브라우저에서 확대해도 선명하고 글자 편집 가능.
 */

import { tr } from '../i18n';
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const transparent = (c: string) => !c || c === 'transparent' || /rgba\(.*,\s*0\)$/.test(c);
const num = (v: string) => parseFloat(v) || 0;

interface Box { x: number; y: number; w: number; h: number }

export function buildSvg(root: HTMLElement, bounds: Box, zoom: number): string {
  const viewport = root.querySelector<HTMLElement>('.react-flow__viewport');
  if (!viewport) throw new Error(tr('도면을 찾을 수 없습니다'));
  const vpRect = viewport.getBoundingClientRect();
  // 화면 좌표 → 도면 좌표
  const fx = (x: number) => (x - vpRect.left) / zoom;
  const fy = (y: number) => (y - vpRect.top) / zoom;
  const parts: string[] = [];
  // 구역·뒤쪽 주석처럼 z-index가 음수인 노드는 케이블보다 먼저 (아래에) 그림
  const under: string[] = [];
  let grayUsed = false;
  const xml = new XMLSerializer();

  // 1) 케이블: React Flow가 그린 SVG 그대로 (클릭 영역용 투명 선 제외)
  root.querySelectorAll<SVGGElement>('.react-flow__edges .react-flow__edge').forEach((g) => {
    const out: string[] = [];
    g.querySelectorAll<SVGPathElement>('path.react-flow__edge-path').forEach((p) => {
      const cs = getComputedStyle(p);
      out.push(
        `<path d="${p.getAttribute('d')}" fill="none" stroke="${cs.stroke}" stroke-width="${cs.strokeWidth}"${cs.strokeDasharray && cs.strokeDasharray !== 'none' ? ` stroke-dasharray="${cs.strokeDasharray}"` : ''}/>`,
      );
    });
    g.querySelectorAll<SVGGElement>('.react-flow__edge-textwrapper').forEach((tw) => {
      const rect = tw.querySelector('rect');
      const text = tw.querySelector('text');
      if (!text) return;
      const tcs = getComputedStyle(text);
      const inner: string[] = [];
      if (rect) {
        const rcs = getComputedStyle(rect);
        inner.push(`<rect x="${rect.getAttribute('x')}" y="${rect.getAttribute('y')}" width="${rect.getAttribute('width')}" height="${rect.getAttribute('height')}" rx="${rect.getAttribute('rx') ?? 0}" fill="${rcs.fill}" stroke="#d8dee8" stroke-width="0.5"/>`);
      }
      inner.push(
        `<text x="${text.getAttribute('x') ?? 0}" y="${text.getAttribute('y') ?? 0}" dy="${text.getAttribute('dy') ?? '0.3em'}" font-size="${tcs.fontSize}" font-weight="${tcs.fontWeight}" fill="${tcs.fill}">${esc(text.textContent ?? '')}</text>`,
      );
      out.push(`<g transform="${tw.getAttribute('transform') ?? ''}">${inner.join('')}</g>`);
    });
    parts.push(`<g class="cable">${out.join('')}</g>`);
  });

  // 2) 장비: 배경·테두리가 있는 요소는 rect, 글자는 text
  root.querySelectorAll<HTMLElement>('.react-flow__node').forEach((nodeEl) => {
    const out: string[] = [];
    const visit = (el: Element) => {
      const he = el as HTMLElement;
      const cs = getComputedStyle(he);
      if (cs.display === 'none' || cs.visibility === 'hidden') return;
      const r = he.getBoundingClientRect();
      // 주석 도형·기호처럼 노드 안에 직접 그린 SVG는 그대로 옮김
      if (el instanceof SVGSVGElement) {
        if (r.width === 0 || r.height === 0) return;
        const vb = el.getAttribute('viewBox');
        const inner = Array.from(el.childNodes).map((c) => xml.serializeToString(c).replace(/ xmlns="[^"]*"/g, '')).join('');
        out.push(
          `<svg x="${fx(r.left).toFixed(1)}" y="${fy(r.top).toFixed(1)}" width="${(r.width / zoom).toFixed(1)}" height="${(r.height / zoom).toFixed(1)}"${vb ? ` viewBox="${vb}" preserveAspectRatio="${el.getAttribute('preserveAspectRatio') ?? 'xMidYMid meet'}"` : ''} overflow="visible">${inner}</svg>`,
        );
        return;
      }
      // 실물 사진
      if (he.tagName === 'IMG' && r.width > 0) {
        const src = (he as HTMLImageElement).currentSrc || (he as HTMLImageElement).src;
        const ics = getComputedStyle(he);
        const op = parseFloat(ics.opacity);
        const gray = ics.filter.includes('grayscale');
        if (gray) grayUsed = true;
        out.push(
          `<image href="${esc(src)}" x="${fx(r.left).toFixed(1)}" y="${fy(r.top).toFixed(1)}" width="${(r.width / zoom).toFixed(1)}" height="${(r.height / zoom).toFixed(1)}" preserveAspectRatio="none"${op < 1 ? ` opacity="${op}"` : ''}${gray ? ' filter="url(#wd-gray)"' : ''}/>`,
        );
        return;
      }
      if (r.width > 0 && r.height > 0 && !he.classList.contains('react-flow__node')) {
        const box = { x: fx(r.left), y: fy(r.top), w: r.width / zoom, h: r.height / zoom };
        const radius = num(cs.borderTopLeftRadius);
        const bw = num(cs.borderTopWidth);
        const uniform = bw > 0 && cs.borderTopStyle !== 'none' && cs.borderTopWidth === cs.borderBottomWidth && cs.borderLeftWidth === cs.borderTopWidth;
        if (!transparent(cs.backgroundColor) || uniform) {
          const dash = cs.borderTopStyle === 'dashed' ? ' stroke-dasharray="4 3"' : '';
          out.push(
            `<rect x="${box.x.toFixed(1)}" y="${box.y.toFixed(1)}" width="${box.w.toFixed(1)}" height="${box.h.toFixed(1)}" rx="${radius}" fill="${transparent(cs.backgroundColor) ? 'none' : cs.backgroundColor}"${uniform ? ` stroke="${cs.borderTopColor}" stroke-width="${bw}"${dash}` : ''}/>`,
          );
        }
        // 아래쪽 구분선만 있는 요소
        if (!uniform && num(cs.borderBottomWidth) > 0 && cs.borderBottomStyle !== 'none') {
          const y = box.y + box.h;
          const dash = cs.borderBottomStyle === 'dashed' ? ' stroke-dasharray="3 2"' : '';
          out.push(`<line x1="${box.x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${(box.x + box.w).toFixed(1)}" y2="${y.toFixed(1)}" stroke="${cs.borderBottomColor}" stroke-width="${num(cs.borderBottomWidth)}"${dash}/>`);
        }
      }
      // 직접 들어 있는 글자
      el.childNodes.forEach((c) => {
        if (c.nodeType !== Node.TEXT_NODE || !c.textContent?.trim()) return;
        const range = document.createRange();
        range.selectNodeContents(c);
        const rr = range.getBoundingClientRect();
        if (rr.width === 0) return;
        const size = num(cs.fontSize);
        const attrs = `font-size="${size}" font-weight="${cs.fontWeight}" fill="${cs.color}"${cs.fontFamily.includes('mono') ? ' font-family="Consolas, D2Coding, monospace"' : ''}`;
        // 여러 줄(줄바꿈·자동 줄넘김)이면 줄마다 따로
        const lines = textLines(c as Text);
        for (const ln of lines.length ? lines : [{ text: c.textContent.trim(), rect: rr }]) {
          if (!ln.text.trim()) continue;
          const baseline = fy(ln.rect.top) + (ln.rect.height / zoom) * 0.5 + size * 0.35;
          out.push(`<text x="${fx(ln.rect.left).toFixed(1)}" y="${baseline.toFixed(1)}" ${attrs}>${esc(ln.text.trim())}</text>`);
        }
      });
      Array.from(el.children).forEach(visit);
    };
    visit(nodeEl);
    const z = parseInt(nodeEl.style.zIndex || getComputedStyle(nodeEl).zIndex, 10);
    (z < 0 ? under : parts).push(`<g class="device" data-id="${esc(nodeEl.dataset.id ?? '')}">${out.join('')}</g>`);
  });

  const pad = 30;
  const vb = `${(bounds.x - pad).toFixed(0)} ${(bounds.y - pad).toFixed(0)} ${(bounds.w + pad * 2).toFixed(0)} ${(bounds.h + pad * 2).toFixed(0)}`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${(bounds.w + pad * 2).toFixed(0)}" height="${(bounds.h + pad * 2).toFixed(0)}" font-family="'Malgun Gothic', 'Noto Sans CJK KR', 'Noto Sans KR', sans-serif">
<rect x="${(bounds.x - pad).toFixed(0)}" y="${(bounds.y - pad).toFixed(0)}" width="100%" height="100%" fill="#ffffff"/>
${grayUsed ? '<defs><filter id="wd-gray"><feColorMatrix type="saturate" values="0"/></filter></defs>' : ''}
${under.join('\n')}
${parts.join('\n')}
</svg>`;
}

/** 글자 노드를 화면에 나뉜 줄 단위로 (한 줄이면 빈 배열) */
function textLines(t: Text): { text: string; rect: DOMRect }[] {
  const s = t.textContent ?? '';
  const whole = document.createRange();
  whole.selectNodeContents(t);
  if (whole.getClientRects().length <= 1 && !s.trim().includes('\n')) return [];
  const lines: { text: string; top: number; left: number; right: number; bottom: number }[] = [];
  const r = document.createRange();
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\n') continue;
    r.setStart(t, i);
    r.setEnd(t, i + 1);
    const b = r.getBoundingClientRect();
    if (b.width === 0 && b.height === 0) continue;
    const last = lines[lines.length - 1];
    if (last && Math.abs(b.top - last.top) < b.height * 0.5) {
      last.text += s[i];
      last.right = Math.max(last.right, b.right);
      last.bottom = Math.max(last.bottom, b.bottom);
    } else lines.push({ text: s[i], top: b.top, left: b.left, right: b.right, bottom: b.bottom });
  }
  return lines.map((l) => ({ text: l.text, rect: new DOMRect(l.left, l.top, l.right - l.left, l.bottom - l.top) }));
}
