/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useEffect, useRef, useState } from 'react';
import type { PageBackground } from '../types';
import { tr } from '../i18n';
import { fmtMm } from '../lib/scale';

interface Props {
  disabled?: boolean;
  bg?: PageBackground;
  pageName: string;
  onPick: () => void;
  onChange: (patch: Partial<PageBackground>) => void;
  onFit: () => void;
  onActual: () => void;
  onRemove: () => void;
  /** 축척 (v1.30) */
  onScale: () => void;
  onClearScale: () => void;
  onEstimate: (slackM: number, overwrite: boolean) => void;
}

/** 도구 막대 "배경 ▾": 현재 페이지의 배경 이미지 넣기·바꾸기·투명도·잠금·맞추기·삭제 */
export default function BackgroundMenu({ disabled, bg, pageName, onPick, onChange, onFit, onActual, onRemove, onScale, onClearScale, onEstimate }: Props) {
  const [slack, setSlack] = useState('1');
  const [overwrite, setOverwrite] = useState(false);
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
  return (
    <div className="note-wrap" ref={ref}>
      <button className="btn" disabled={disabled} onClick={() => setOpen((o) => !o)} aria-expanded={open} title={tr('이 페이지 배경에 평면도·현장 사진·캐비닛 도면을 깔기')}>{tr('배경{0} ▾', { 0: bg ? (bg.locked ? ' 🔒' : ' ●') : '' })}</button>
      {open && (
        <div className="note-menu bg-menu" role="menu">
          <h4>{tr('{0} 배경 이미지', { 0: pageName })}</h4>
          {!bg ? (
            <>
              <p className="hint">{tr('평면도·배치도·현장 사진·캐비닛 도면(PDF·PNG·JPG)을 장비 아래에 깔아 실제 위치에 맞춰 그릴 수 있습니다. PDF는 쪽을 골라 넣고, 긴 변 4000픽셀까지 저장됩니다.')}</p>
              <button className="btn btn--primary bg-menu__main" onClick={() => { setOpen(false); onPick(); }}>{tr('도면·이미지 넣기…')}</button>
            </>
          ) : (
            <>
              {bg.name && <p className="muted bg-menu__name" title={bg.name}>{bg.name}</p>}
              <label className="bg-menu__row">
                <span>{tr('불투명도')}</span>
                <input type="range" min={10} max={100} step={5} value={Math.round(bg.opacity * 100)} onChange={(e) => onChange({ opacity: Number(e.target.value) / 100 })} aria-label={tr('불투명도')} />
                <b>{Math.round(bg.opacity * 100)}%</b>
              </label>
              <label className="check"><input type="checkbox" checked={!!bg.gray} onChange={(e) => onChange({ gray: e.target.checked || undefined })} />{' '}{tr('흑백으로 (색 있는 선이 잘 보이게)')}</label>
              <label className="check">
                <input type="checkbox" checked={bg.locked} onChange={(e) => onChange({ locked: e.target.checked })} />{' '}{tr('잠금')}{' '}<small className="muted">{tr('(잠그면 클릭·끌기가 배경을 지나쳐 장비 작업만 됨)')}</small>
              </label>
              <div className="bg-menu__btns">
                <button className="btn btn--sm" onClick={onFit} title={tr('이 페이지 장비가 모두 들어가게 배경 크기·위치 맞추기')}>{tr('장비에 맞추기')}</button>
                <button className="btn btn--sm" onClick={onActual} title={tr('이미지 1픽셀 = 도면 1칸')}>{tr('원래 크기')}</button>
                <button className="btn btn--sm" onClick={() => { setOpen(false); onPick(); }}>{tr('다른 이미지로…')}</button>
                <button className="btn btn--sm btn--danger-ghost" onClick={() => { setOpen(false); onRemove(); }}>{tr('배경 빼기')}</button>
              </div>
              <p className="hint">{bg.locked ? tr('위치·크기를 바꾸려면 잠금을 푸세요.') : tr('배경을 끌어 옮기고, 선택한 상태에서 모서리를 끌어 크기를 맞춘 뒤 잠그세요.')}</p>
              <h4 className="bg-menu__sub">{tr('축척')}</h4>
              {bg.mmPerUnit ? (
                <>
                  <p className="muted bg-menu__scale">{tr('1칸 = {0} · 배경 {1} × {2}', { 0: fmtMm(bg.mmPerUnit), 1: fmtMm(bg.w * bg.mmPerUnit), 2: fmtMm(bg.h * bg.mmPerUnit) })}</p>
                  <div className="bg-menu__btns">
                    <button className="btn btn--sm" onClick={() => { setOpen(false); onScale(); }}>{tr('다시 맞추기…')}</button>
                    <button className="btn btn--sm btn--danger-ghost" onClick={onClearScale}>{tr('축척 지우기')}</button>
                  </div>
                  <div className="bg-menu__est">
                    <label className="bg-menu__row">
                      <span>{tr('여유 길이')}</span>
                      <input aria-label={tr('여유 길이')} inputMode="decimal" value={slack} onChange={(e) => setSlack(e.target.value)} style={{ width: 52 }} /> m
                    </label>
                    <label className="check"><input type="checkbox" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} />{' '}{tr('이미 적은 길이도 덮어쓰기')}</label>
                    <button className="btn btn--sm btn--primary" onClick={() => { setOpen(false); onEstimate(Math.max(0, Number(slack.replace(',', '.')) || 0), overwrite); }}>{tr('케이블 길이 추정')}</button>
                    <p className="hint">{tr('장비 사이 가로+세로 거리에 여유를 더해 0.5m 단위로 올립니다. 추정값은 ≈ 표시가 붙고, 손으로 고치면 없어집니다.')}</p>
                  </div>
                </>
              ) : (
                <>
                  <p className="hint">{tr('길이를 아는 두 점을 찍어 실제 축척을 맞추면 케이블 길이 추정, 축척 막대, mm 실척 DXF를 쓸 수 있습니다.')}</p>
                  <button className="btn btn--sm" onClick={() => { setOpen(false); onScale(); }}>{tr('축척 맞추기…')}</button>
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
