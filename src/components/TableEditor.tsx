/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useState, type ReactNode } from 'react';
import { useModalKeys } from './useModalKeys';
import { tr } from '../i18n';

export type Row = Record<string, string | undefined>;

export interface Col<T> {
  key: keyof T & string;
  label: string;
  width?: string;
  placeholder?: string;
  /** 고르기 칸 (값, 표시) */
  options?: [string, string][];
}

/** 엑셀에서 복사한 표(탭/쉼표) → 행. 첫 줄이 열 제목이면 건너뜀 */
export function parseTable<T extends Row>(text: string, cols: Col<T>[]): T[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.split(l.includes('\t') ? '\t' : ',').map((c) => c.trim()))
    .filter((r) => r.some(Boolean));
  const labels = new Set(cols.flatMap((c) => [c.label, c.key]).map((x) => x.replace(/\s/g, '').toLowerCase()));
  if (lines.length && lines[0].some((c) => labels.has(c.replace(/\s/g, '').toLowerCase()) || /^(핀|pin|no|번호)$/i.test(c))) lines.shift();
  return lines.map((cells) => Object.fromEntries(cols.map((c, i) => [c.key, cells[i] ?? ''])) as T);
}

/** 표 편집 (줄 추가·삭제·엑셀 붙여넣기). 첫 열만 있는 줄은 빈 줄로 봄 */
export function TableEditor<T extends Row>({ cols, list, setList, blank, extra }: {
  cols: Col<T>[];
  list: T[];
  setList: (fn: (l: T[]) => T[]) => void;
  blank: () => T;
  extra?: ReactNode;
}) {
  const [paste, setPaste] = useState('');
  const set = (i: number, k: keyof T, v: string) => setList((l) => l.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const move = (i: number, d: number) =>
    setList((l) => {
      const j = i + d;
      if (j < 0 || j >= l.length) return l;
      const next = [...l];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  return (
    <>
      <table className="lib__table tbl__table">
        <thead>
          <tr>
            <th style={{ width: 28 }}>#</th>
            {cols.map((c) => <th key={c.key} style={{ width: c.width }}>{c.label}</th>)}
            <th style={{ width: 64 }} />
          </tr>
        </thead>
        <tbody>
          {list.map((r, i) => (
            <tr key={i}>
              <td className="muted">{i + 1}</td>
              {cols.map((c) => (
                <td key={c.key}>
                  {c.options ? (
                    <select value={r[c.key] ?? ''} onChange={(e) => set(i, c.key, e.target.value)}>
                      <option value="" />
                      {c.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  ) : (
                    <input value={r[c.key] ?? ''} placeholder={c.placeholder} onChange={(e) => set(i, c.key, e.target.value)} />
                  )}
                </td>
              ))}
              <td className="tbl__ops">
                <button className="icon-btn" title={tr('위로')} onClick={() => move(i, -1)}>↑</button>
                <button className="icon-btn" title={tr('줄 삭제')} onClick={() => setList((l) => l.filter((_, j) => j !== i))}>×</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="tbl__row">
        <button className="btn btn--sm" onClick={() => setList((l) => [...l, blank()])}>{tr('+ 줄 추가')}</button>
        {extra}
      </div>
      <details className="tbl__paste">
        <summary>{tr('엑셀에서 붙여넣기')}</summary>
        <textarea rows={5} value={paste} placeholder={tr('엑셀에서 {0} 열을 복사해 붙여넣기', { 0: cols.map((c) => c.label).join(' · ') })} onChange={(e) => setPaste(e.target.value)} />
        <div className="tbl__row">
          <button
            className="btn btn--sm"
            disabled={!paste.trim()}
            onClick={() => {
              const filled = (r: T) => cols.slice(1).some((c) => (r[c.key] ?? '').trim());
              const parsed = parseTable(paste, cols);
              setList((l) => [...l.filter(filled), ...parsed]);
              setPaste('');
            }}
          >{tr('아래에 추가')}</button>
        </div>
      </details>
    </>
  );
}

/**
 * 빈 줄 제외 + 앞뒤 공백 정리.
 * keepFirst: 첫 열만 있어도 남김 (핀맵: 이름 없는 빈 핀도 커넥터의 핀)
 * 아니면 첫 열(자동 번호)만 있는 줄은 빈 줄로 봄
 */
export function cleanRows<T extends Row>(list: T[], cols: Col<T>[], keepFirst = false): T[] {
  return list
    .filter((r) => (keepFirst ? cols : cols.slice(1)).some((c) => (r[c.key] ?? '').trim()))
    .map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, (v ?? '').trim()])) as T);
}

/** 표 편집 창 (핀맵·결선표·하네스 결선 공용) */
export function TableDialog<T extends Row>({
  title, hint, cols, rows, blank, onSave, onClose, extra, aside, wide, keepFirst,
}: {
  title: string;
  hint: string;
  cols: Col<T>[];
  rows: T[];
  blank: () => T;
  onSave: (rows: T[]) => void;
  onClose: () => void;
  extra?: (set: (rows: T[]) => void, list: T[]) => ReactNode;
  /** 오른쪽 보조 영역 (예: 핀 배치 그림) */
  aside?: (list: T[]) => ReactNode;
  wide?: boolean;
  /** 첫 열만 있는 줄도 저장 (핀맵) */
  keepFirst?: boolean;
}) {
  const [list, setList] = useState<T[]>(() => (rows.length ? rows.map((r) => ({ ...r })) : [blank()]));
  const changed = () => JSON.stringify(cleanRows(list, cols, keepFirst)) !== JSON.stringify(cleanRows(rows, cols, keepFirst));
  const close = () => (!changed() || confirm(tr('저장하지 않고 닫을까요?'))) && onClose();
  const root = useModalKeys(close);

  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className={`modal tbl ${wide ? 'tbl--wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={root} onKeyDown={(e) => e.stopPropagation()}>
        <header className="lib__head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={close} aria-label={tr('닫기')}>×</button>
        </header>
        <p className="tbl__hint muted">{hint}</p>
        <div className={`tbl__body ${aside ? 'tbl__body--split' : ''}`}>
          <div>
            <TableEditor cols={cols} list={list} setList={setList} blank={blank} extra={extra?.((rows) => setList(() => rows), list)} />
          </div>
          {aside && <div className="tbl__aside">{aside(list)}</div>}
        </div>
        <footer className="pe__foot">
          <button className="btn" onClick={close}>{tr('취소')}</button>
          <button className="btn btn--primary" onClick={() => onSave(cleanRows(list, cols, keepFirst))}>{tr('저장')}</button>
        </footer>
      </div>
    </div>
  );
}
