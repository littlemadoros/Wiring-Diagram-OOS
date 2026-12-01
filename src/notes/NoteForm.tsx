/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useState } from 'react';
import CommitNumber from '../components/CommitNumber';
import { pickPanelImage } from '../lib/panel';
import type { Note } from '../types';
import { NOTE_KINDS } from './kinds';
import { SYMBOLS, SymbolSvg } from './symbols';
import { tr } from '../i18n';

const COLORS = [
  { c: '#0f172a', n: tr('검정') }, { c: '#dc2626', n: tr('빨강') }, { c: '#ea580c', n: tr('주황') }, { c: '#ca8a04', n: tr('노랑') },
  { c: '#16a34a', n: tr('초록') }, { c: '#2563eb', n: tr('파랑') }, { c: '#7c3aed', n: tr('보라') }, { c: '#64748b', n: tr('회색') },
];
const FILLS = [
  { c: '', n: tr('없음') }, { c: '#ffffff', n: tr('흰색') }, { c: '#fffbeb', n: tr('연노랑') }, { c: '#fef2f2', n: tr('연빨강') },
  { c: '#eff6ff', n: tr('연파랑') }, { c: '#f0fdf4', n: tr('연초록') }, { c: '#f1f5f9', n: tr('연회색') },
];

interface Props {
  note: Note;
  onChange: (id: string, patch: Partial<Note>) => void;
  onDelete: (id: string) => void;
  onDuplicate: (id: string) => void;
}

export default function NoteForm({ note: n, onChange, onDelete, onDuplicate }: Props) {
  const set = (patch: Partial<Note>) => onChange(n.id, patch);
  const [imgErr, setImgErr] = useState('');
  const kind = NOTE_KINDS.find((k) => k.kind === n.kind);
  const textual = n.kind === 'text' || n.kind === 'callout' || n.kind === 'rect' || n.kind === 'roundrect' || n.kind === 'ellipse';
  const shape = n.kind === 'rect' || n.kind === 'roundrect' || n.kind === 'ellipse' || n.kind === 'callout' || n.kind === 'text';
  const linear = n.kind === 'arrow' || n.kind === 'line';

  return (
    <aside className="props note-form">
      <h2 className="panel-title">{tr('주석 · {0}', { 0: kind?.label ?? n.kind })}</h2>
      <p className="hint">{tr('주석은 보이기만 하는 표시층입니다. 장비 목록·케이블 결선표·전기 점검에는 들어가지 않습니다.')}</p>

      {textual && (
        <label className="field">
          <span>{tr('글')}</span>
          <textarea rows={4} value={n.text ?? ''} onChange={(e) => set({ text: e.target.value })} placeholder={tr('표시할 글 (줄바꿈 가능)')} />
        </label>
      )}
      {textual && (
        <label className="field">
          <span>{tr('글자 크기')}</span>
          <CommitNumber value={n.fontSize ?? 13} min={8} max={72} onCommit={(v) => set({ fontSize: v })} />
        </label>
      )}

      {n.kind === 'symbol' && (
        <div className="field">
          <span>{tr('기호')}</span>
          <div className="note-symbols">
            {SYMBOLS.map((s) => (
              <button key={s.id} className={`note-symbols__item ${n.symbol === s.id ? 'is-on' : ''}`} title={s.label} onClick={() => set({ symbol: s.id })}>
                <SymbolSvg id={s.id} color={n.color ?? '#0f172a'} size={28} />
              </button>
            ))}
          </div>
          <small className="muted">{SYMBOLS.find((s) => s.id === n.symbol)?.label}</small>
        </div>
      )}

      {n.kind !== 'image' && (
        <div className="field">
          <span>{linear ? tr('선 색') : n.kind === 'symbol' ? tr('색 (전기 기호만)') : tr('선·글자 색')}</span>
          <div className="swatches">
            {COLORS.map((x) => (
              <button key={x.c} className={`swatch ${(n.color ?? '#0f172a') === x.c ? 'is-on' : ''}`} style={{ background: x.c }} title={x.n} onClick={() => set({ color: x.c })} />
            ))}
          </div>
        </div>
      )}
      {shape && (
        <div className="field">
          <span>{tr('채우기')}</span>
          <div className="swatches">
            {FILLS.filter((x) => x.c || n.kind !== 'callout').map((x) => (
              <button
                key={x.c || 'none'}
                className={`swatch ${(n.fill ?? '') === x.c ? 'is-on' : ''} ${x.c ? '' : 'swatch--none'}`}
                style={{ background: x.c || undefined }}
                title={x.n}
                onClick={() => set({ fill: x.c || undefined })}
              />
            ))}
          </div>
        </div>
      )}
      {(linear || (shape && n.kind !== 'text')) && (
        <label className="check">
          <input type="checkbox" checked={!!n.dashed} onChange={(e) => set({ dashed: e.target.checked || undefined })} />{' '}{tr('점선')}</label>
      )}
      {n.kind === 'arrow' && (
        <label className="field">
          <span>{tr('화살촉')}</span>
          <select value={n.head ?? 'end'} onChange={(e) => set({ head: e.target.value as Note['head'] })}>
            <option value="end">{tr('한쪽 →')}</option>
            <option value="both">{tr('양쪽 ↔')}</option>
          </select>
        </label>
      )}
      {linear && (
        <label className="field">
          <span>{tr('각도 (°)')}</span>
          <div className="row">
            <CommitNumber value={n.rotate ?? 0} min={-360} max={360} onCommit={(v) => set({ rotate: v })} />
            {[0, 45, 90, 135, 180, -45, -90].map((a) => (
              <button key={a} className="btn btn--sm" onClick={() => set({ rotate: a })}>{a}</button>
            ))}
          </div>
        </label>
      )}
      {n.kind === 'callout' && (
        <label className="field">
          <span>{tr('꼬리 방향')}</span>
          <select value={n.tail ?? 'bottom'} onChange={(e) => set({ tail: e.target.value as Note['tail'] })}>
            <option value="bottom">{tr('아래')}</option>
            <option value="top">{tr('위')}</option>
            <option value="left">{tr('왼쪽')}</option>
            <option value="right">{tr('오른쪽')}</option>
          </select>
        </label>
      )}
      {n.kind === 'image' && (
        <div className="field">
          <span>{tr('그림')}</span>
          <button
            className="btn"
            onClick={async () => {
              setImgErr('');
              try {
                const img = await pickPanelImage(tr('주석 그림 열기'));
                if (!img) return;
                // 원래 비율 유지, 너비는 지금 크기 기준
                const w = n.w;
                set({ image: img.image, h: Math.max(24, Math.round((w * img.h) / Math.max(1, img.w))) });
              } catch (err) {
                setImgErr(err instanceof Error ? err.message : String(err));
              }
            }}
          >
            {n.image ? tr('그림 바꾸기…') : tr('그림 고르기…')}
          </button>
          {imgErr && <small className="error">{imgErr}</small>}
        </div>
      )}

      <div className="field">
        <span>{tr('위치·크기')}</span>
        <div className="row note-form__geo">
          <label>X <CommitNumber value={n.x} onCommit={(v) => set({ x: v })} /></label>
          <label>Y <CommitNumber value={n.y} onCommit={(v) => set({ y: v })} /></label>
          <label>W <CommitNumber value={n.w} min={16} onCommit={(v) => set({ w: v })} /></label>
          <label>H <CommitNumber value={n.h} min={12} onCommit={(v) => set({ h: v })} /></label>
        </div>
      </div>
      <label className="field">
        <span>{tr('겹침 순서')}</span>
        <select value={n.layer ?? defaultLayer(n.kind)} onChange={(e) => set({ layer: e.target.value as Note['layer'] })}>
          <option value="front">{tr('장비 위 (앞)')}</option>
          <option value="back">{tr('장비 아래 (뒤)')}</option>
        </select>
      </label>
      <p className="hint">{tr('끌어서 옮기고, 선택한 상태에서 모서리를 끌어 크기를 바꿉니다. Delete 키로 지웁니다.')}</p>
      <div className="row">
        <button className="btn" onClick={() => onDuplicate(n.id)}>{tr('복제')}</button>
        <button className="btn btn--danger" onClick={() => onDelete(n.id)}>{tr('주석 삭제')}</button>
      </div>
    </aside>
  );
}

/** 넓은 도형은 기본으로 장비 뒤, 글·기호·화살표는 앞 */
export const defaultLayer = (k: Note['kind']): 'front' | 'back' => (k === 'rect' || k === 'roundrect' || k === 'ellipse' ? 'back' : 'front');
