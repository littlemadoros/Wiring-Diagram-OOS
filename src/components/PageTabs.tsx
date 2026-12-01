/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useRef, useState } from 'react';
import type { Page } from '../types';
import { tr } from '../i18n';

interface Props {
  pages: Page[];
  current: string;
  counts: Record<string, number>;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
}

/** 도면 페이지 탭 (엑셀 시트처럼). 더블클릭으로 이름 바꾸기 */
export default function PageTabs({ pages, current, counts, onSelect, onAdd, onRename, onDelete }: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  // Esc로 취소할 때는 blur에서 이름을 바꾸지 않음
  const cancelled = useRef(false);
  return (
    <div className="pagetabs" role="tablist" aria-label={tr('도면 페이지')}>
      {pages.map((p, i) => (
        <div key={p.id} className={`pagetab ${p.id === current ? 'is-on' : ''}`} role="tab" aria-selected={p.id === current}>
          {editing === p.id ? (
            <input
              autoFocus
              defaultValue={p.name}
              onFocus={() => (cancelled.current = false)}
              onBlur={(e) => {
                if (!cancelled.current) onRename(p.id, e.target.value.trim() || p.name);
                setEditing(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                if (e.key === 'Escape') {
                  cancelled.current = true;
                  (e.target as HTMLInputElement).blur();
                }
              }}
            />
          ) : (
            <button onClick={() => onSelect(p.id)} onDoubleClick={() => setEditing(p.id)} title={tr('더블클릭: 이름 바꾸기')}>
              <small>{i + 1}</small> {p.name} <em>{counts[p.id] ?? 0}</em>
            </button>
          )}
          {pages.length > 1 && p.id === current && editing !== p.id && (
            <button className="pagetab__del" onClick={() => onDelete(p.id)} title={tr('페이지 삭제')}>×</button>
          )}
        </div>
      ))}
      <button className="pagetab-add" onClick={onAdd} title={tr('새 페이지')}>{tr('+ 페이지')}</button>
    </div>
  );
}
