/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * PDF 도면 → 배경 그림 (v1.30)
 * - pdf.js 를 처음 쓸 때만 불러옴 (프로그램 시작 속도 영향 없음), 작업자(worker)는 묶음 안에 포함 → 폐쇄망에서도 됨
 * - 고른 쪽을 긴 변 maxSide 픽셀로 그려 PNG/JPEG data URL. 종이 크기(mm)도 돌려줌 → "도면 축척 1:N"으로 바로 축척 설정
 */
import type { PDFDocumentProxy } from 'pdfjs-dist';

let lib: Promise<typeof import('pdfjs-dist')> | null = null;
function pdfjs() {
  if (!lib)
    lib = (async () => {
      const [m, W] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?worker&inline')]);
      m.GlobalWorkerOptions.workerPort = new W.default();
      return m;
    })();
  return lib;
}

export async function openPdf(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  const m = await pdfjs();
  // pdf.js 가 버퍼를 넘겨받아 비우므로 사본으로
  return m.getDocument({ data: bytes.slice(), isEvalSupported: false, disableFontFace: false }).promise;
}

const PT_MM = 25.4 / 72;

/** 한 쪽을 그림으로. 종이 크기는 mm */
export async function renderPdfPage(doc: PDFDocumentProxy, pageNo: number, maxSide = 4000): Promise<{ image: string; w: number; h: number; paperMm: [number, number] }> {
  const page = await doc.getPage(pageNo);
  const v1 = page.getViewport({ scale: 1 });
  const scale = maxSide / Math.max(v1.width, v1.height);
  const vp = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(vp.width);
  canvas.height = Math.round(vp.height);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  // 선 도면은 PNG가 글자가 또렷, 사진이 섞인 큰 도면은 JPEG가 훨씬 작음
  const png = canvas.toDataURL('image/png');
  const jpg = canvas.toDataURL('image/jpeg', 0.9);
  const image = png.length < jpg.length * 1.6 ? png : jpg;
  page.cleanup();
  return { image, w: canvas.width, h: canvas.height, paperMm: [Math.round(v1.width * PT_MM), Math.round(v1.height * PT_MM)] };
}

/** 쪽 고르기용 작은 그림 */
export async function pdfThumb(doc: PDFDocumentProxy, pageNo: number, side = 180) {
  const r = await renderPdfPage(doc, pageNo, side);
  return r.image;
}
