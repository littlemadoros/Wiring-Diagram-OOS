/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { pdfThumb } from '../lib/pdfBg';
import { tr } from '../i18n';

const MAX_THUMBS = 60;

/** 여러 쪽 PDF에서 배경으로 쓸 쪽 고르기. 고른 쪽 번호(1부터), 취소하면 null */
export function askPdfPage(doc: PDFDocumentProxy, name: string): Promise<number | null> {
  return new Promise((resolve) => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    const done = (n: number | null) => {
      root.unmount();
      host.remove();
      resolve(n);
    };
    root.render(<PdfPageDialog doc={doc} name={name} onDone={done} />);
  });
}

function PdfPageDialog({ doc, name, onDone }: { doc: PDFDocumentProxy; name: string; onDone: (n: number | null) => void }) {
  const n = Math.min(doc.numPages, MAX_THUMBS);
  const [thumbs, setThumbs] = useState<(string | null)[]>(() => Array(n).fill(null));
  const [pick, setPick] = useState(1);
  useEffect(() => {
    let stop = false;
    (async () => {
      for (let i = 1; i <= n && !stop; i++) {
        try {
          const t = await pdfThumb(doc, i);
          if (!stop) setThumbs((ts) => ts.map((x, k) => (k === i - 1 ? t : x)));
        } catch {
          /* 그 쪽은 그림 없이 */
        }
      }
    })();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDone(null);
    };
    window.addEventListener('keydown', key, true);
    return () => {
      stop = true;
      window.removeEventListener('keydown', key, true);
    };
  }, [doc, n, onDone]);
  return (
    <div className="modal-backdrop modal-backdrop--top" onPointerDown={(e) => e.target === e.currentTarget && onDone(null)}>
      <div className="modal pdfpick" role="dialog" aria-modal="true" aria-label={tr('PDF 쪽 고르기')}>
        <header className="lib__head">
          <h2>{tr('배경으로 쓸 쪽 고르기')}</h2>
          <span className="muted pdfpick__name" title={name}>{name} · {tr('{0}쪽', { 0: doc.numPages })}</span>
          <button className="icon-btn" onClick={() => onDone(null)} aria-label={tr('닫기')}>×</button>
        </header>
        <div className="pdfpick__grid">
          {thumbs.map((t, i) => (
            <button key={i} className={`pdfpick__page${pick === i + 1 ? ' is-on' : ''}`} onClick={() => setPick(i + 1)} onDoubleClick={() => onDone(i + 1)} data-page={i + 1}>
              {t ? <img src={t} alt="" /> : <span className="muted">…</span>}
              <small>{i + 1}</small>
            </button>
          ))}
        </div>
        {doc.numPages > MAX_THUMBS && (
          <label className="pdfpick__more">
            {tr('쪽 번호')}{' '}
            <input type="number" min={1} max={doc.numPages} value={pick} onChange={(e) => setPick(Math.min(doc.numPages, Math.max(1, Number(e.target.value) || 1)))} />
          </label>
        )}
        <footer className="pe__foot">
          <span style={{ flex: 1 }} />
          <button className="btn btn--sm" onClick={() => onDone(null)}>{tr('취소')}</button>
          <button className="btn btn--sm btn--primary" onClick={() => onDone(pick)}>{tr('{0}쪽 넣기', { 0: pick })}</button>
        </footer>
      </div>
    </div>
  );
}
