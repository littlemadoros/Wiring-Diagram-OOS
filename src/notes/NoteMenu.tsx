/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useEffect, useRef, useState } from 'react';
import type { NoteKind } from '../types';
import { NOTE_KINDS } from './kinds';
import { SYMBOLS, SymbolSvg } from './symbols';
import { tr } from '../i18n';

/** 도구 막대의 "주석 ▾" 메뉴 */
export default function NoteMenu({ disabled, onAdd }: { disabled?: boolean; onAdd: (kind: NoteKind, symbol?: string) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', down);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('mousedown', down);
      window.removeEventListener('keydown', key);
    };
  }, [open]);
  const pick = (k: NoteKind, s?: string) => {
    setOpen(false);
    onAdd(k, s);
  };
  return (
    <div className="note-wrap" ref={ref}>
      <button className="btn" disabled={disabled} onClick={() => setOpen((o) => !o)} title={tr('글상자·말풍선·화살표·도형·안전 기호·그림 (보이기만 하는 주석, 목록·점검에서 제외)')} aria-expanded={open}>{tr('주석 ▾')}</button>
      {open && (
        <div className="note-menu" role="menu">
          <div className="note-menu__grid">
            {NOTE_KINDS.filter((k) => k.kind !== 'symbol').map((k) => (
              <button key={k.kind} className="note-menu__item" role="menuitem" data-kind={k.kind} onClick={() => pick(k.kind)}>
                <span className="note-menu__icon">{k.icon}</span>
                {k.label}
              </button>
            ))}
          </div>
          <h4>{tr('기호')}</h4>
          <div className="note-menu__symbols">
            {SYMBOLS.map((s) => (
              <button key={s.id} className="note-menu__item" role="menuitem" data-symbol={s.id} title={s.label} onClick={() => pick('symbol', s.id)}>
                <SymbolSvg id={s.id} size={24} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
