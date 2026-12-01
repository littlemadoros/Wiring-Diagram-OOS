/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { DEFAULT_PANEL_WIDTH, imageKb, labelMode, pickPanelImage, type LabelMode } from '../lib/panel';
import { signalColor } from '../signals';
import CommitNumber from './CommitNumber';
import type { DevicePanel, Port } from '../types';
import { tr } from '../i18n';

interface Props {
  name: string;
  ports: Port[];
  panel: DevicePanel;
  onSave: (panel: DevicePanel) => void;
  onRemove: () => void;
  onClose: () => void;
}

const ZOOMS = [1, 1.5, 2, 3];
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/**
 * 포트 위치 편집 창
 * - 오른쪽 목록에서 포트를 고르고 사진을 누르면 그 자리에 놓임 → 다음 안 놓인 포트로 자동 이동
 * - 놓인 점은 끌어서 옮김, 목록의 × 로 배치 해제
 * - 저장 전까지는 도면에 반영되지 않음 (취소 가능)
 */
export default function PanelEditor({ name, ports, panel, onSave, onRemove, onClose }: Props) {
  const [draft, setDraft] = useState<DevicePanel>(() => structuredClone(panel));
  const [active, setActive] = useState<string | null>(() => ports.find((p) => !panel.pins[p.id])?.id ?? ports[0]?.id ?? null);
  const [zoom, setZoom] = useState(1);
  const [filter, setFilter] = useState('');
  const imgRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; moved: boolean } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const placedCount = ports.filter((p) => draft.pins[p.id]).length;
  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return q ? ports.filter((p) => p.name.toLowerCase().includes(q)) : ports;
  }, [ports, filter]);

  const rootRef = useRef<HTMLDivElement>(null);
  const changed = () => draft.image !== panel.image || draft.width !== panel.width || draft.labels !== panel.labels || JSON.stringify(draft.pins) !== JSON.stringify(panel.pins);
  // 찍은 위치를 실수로 버리지 않도록
  const requestClose = () => {
    if (!changed() || confirm(tr('저장하지 않고 닫을까요? 이번에 찍은 포트 위치가 사라집니다.'))) onClose();
  };
  const closeRef = useRef(requestClose);
  closeRef.current = requestClose;

  // 창이 열려 있는 동안 키 입력이 뒤의 도면으로 가지 않게 (Delete로 장비가 지워지는 등)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeRef.current();
        return;
      }
      if (!rootRef.current?.contains(e.target as Node)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  // 고른 포트가 목록에서 보이도록
  useEffect(() => {
    listRef.current?.querySelector(`[data-port="${CSS.escape(active ?? '')}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const at = (e: { clientX: number; clientY: number }) => {
    const r = imgRef.current!.getBoundingClientRect();
    return { x: +clamp01((e.clientX - r.left) / r.width).toFixed(4), y: +clamp01((e.clientY - r.top) / r.height).toFixed(4) };
  };
  const setPin = (id: string, pin: { x: number; y: number } | null) =>
    setDraft((d) => {
      const pins = { ...d.pins };
      if (pin) pins[id] = pin;
      else delete pins[id];
      return { ...d, pins };
    });
  const nextUnplaced = (after: string, pins: Record<string, unknown>) => {
    const i = ports.findIndex((p) => p.id === after);
    const order = [...ports.slice(i + 1), ...ports.slice(0, i)];
    return order.find((p) => !pins[p.id])?.id ?? null;
  };

  const onPhotoClick = (e: RPointerEvent<HTMLDivElement>) => {
    if (drag.current || !active || (e.target as HTMLElement).closest('.pe-pin')) return;
    const pin = at(e);
    const pins = { ...draft.pins, [active]: pin };
    setPin(active, pin);
    setActive(nextUnplaced(active, pins) ?? active);
  };

  const startDrag = (e: RPointerEvent, id: string) => {
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { id, moved: false };
    setActive(id);
  };
  const moveDrag = (e: RPointerEvent) => {
    if (!drag.current) return;
    drag.current.moved = true;
    setPin(drag.current.id, at(e));
  };
  const endDrag = () => {
    // 클릭 이벤트가 사진으로 번지지 않도록 한 박자 뒤에 해제
    setTimeout(() => (drag.current = null), 0);
  };

  const replaceImage = async () => {
    try {
      const img = await pickPanelImage();
      if (img) setDraft((d) => ({ ...d, ...img }));
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  };

  const width = draft.width ?? DEFAULT_PANEL_WIDTH;

  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && requestClose()}>
      <div className="modal pe" role="dialog" aria-modal="true" aria-label={tr('포트 위치 편집')} ref={rootRef} onKeyDown={(e) => e.stopPropagation()}>
        <header className="pe__head">
          <h2>{tr('포트 위치 편집 · {0}', { 0: name })}</h2>
          <span className="pe__count">
            {tr('{0}/{1} 배치', { 0: placedCount, 1: ports.length })}</span>
          <div className="pe__zoom">
            {ZOOMS.map((z) => (
              <button key={z} className={`btn btn--sm ${zoom === z ? 'btn--primary' : ''}`} onClick={() => setZoom(z)}>
                {z * 100}%
              </button>
            ))}
          </div>
        </header>

        <div className="pe__body">
          <div className="pe__stage">
            <div
              ref={imgRef}
              className={`pe__photo ${active ? 'is-placing' : ''}`}
              style={{ width: `${zoom * 100}%`, aspectRatio: `${draft.w} / ${draft.h}` }}
              onPointerUp={onPhotoClick}
              onPointerMove={moveDrag}
            >
              <img src={draft.image} alt="" draggable={false} />
              {ports.map((p) => {
                const pin = draft.pins[p.id];
                if (!pin) return null;
                return (
                  <button
                    key={p.id}
                    className={`pe-pin ${active === p.id ? 'is-active' : ''}`}
                    style={{ left: `${pin.x * 100}%`, top: `${pin.y * 100}%`, background: signalColor(p.signal) }}
                    title={tr('{0} (끌어서 이동)', { 0: p.name })}
                    onPointerDown={(e) => startDrag(e, p.id)}
                    onPointerUp={endDrag}
                  >
                    <span>{p.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <aside className="pe__side">
            <p className="pe__hint">
              {active ? (
                <>
                  <b>{ports.find((p) => p.id === active)?.name}</b>{' '}{tr('— 사진에서 위치를 누르세요.')}</>
              ) : (
                tr('목록에서 포트를 고르세요.')
              )}
              <br />{tr('점은 끌어서 옮길 수 있습니다.')}</p>
            <input className="pe__filter" placeholder={tr('포트 검색')} value={filter} onChange={(e) => setFilter(e.target.value)} />
            <div className="pe__list" ref={listRef}>
              {shown.map((p) => (
                <div
                  key={p.id}
                  data-port={p.id}
                  className={`pe__port ${active === p.id ? 'is-active' : ''} ${draft.pins[p.id] ? 'is-placed' : ''}`}
                  onClick={() => setActive(p.id)}
                >
                  <i style={{ background: signalColor(p.signal) }} />
                  <span>{p.name}</span>
                  {draft.pins[p.id] ? (
                    <button
                      className="icon-btn"
                      title={tr('배치 해제')}
                      onClick={(e) => {
                        e.stopPropagation();
                        setPin(p.id, null);
                      }}
                    >
                      ×
                    </button>
                  ) : (
                    <em>{tr('미배치')}</em>
                  )}
                </div>
              ))}
            </div>
            <div className="pe__opts">
              <label className="field">
                <span>{tr('캔버스 사진 폭 (px)')}</span>
                <CommitNumber value={width} min={200} max={1600} onCommit={(v) => setDraft((d) => ({ ...d, width: v }))} />
              </label>
              <label className="field">
                <span>{tr('사진 위 포트 이름')}</span>
                <select value={labelMode(draft)} onChange={(e) => setDraft((d) => ({ ...d, labels: e.target.value as LabelMode }))}>
                  <option value="name">{tr('전체 이름')}</option>
                  <option value="short">{tr('번호만 (예: 38 ETH0 → 38)')}</option>
                  <option value="none">{tr('숨김 (마우스를 올리면 표시)')}</option>
                </select>
              </label>
              <p className="muted">{tr('사진 {0}×{1}px · 약 {2}KB (도면 파일에 포함)', { 0: draft.w, 1: draft.h, 2: imageKb(draft.image) })}</p>
              <div className="pe__row">
                <button className="btn btn--sm" onClick={replaceImage}>{tr('사진 바꾸기…')}</button>
                <button className="btn btn--sm" onClick={() => setDraft((d) => ({ ...d, pins: {} }))} disabled={!placedCount}>{tr('전체 배치 해제')}</button>
                <button
                  className="btn btn--sm btn--danger"
                  onClick={() => confirm(tr('사진과 포트 위치를 지울까요? (포트와 케이블은 그대로 남습니다)')) && onRemove()}
                >{tr('사진 삭제')}</button>
              </div>
            </div>
          </aside>
        </div>

        <footer className="pe__foot">
          <button className="btn" onClick={requestClose}>{tr('취소')}</button>
          <button className="btn btn--primary" onClick={() => onSave(draft)}>{tr('저장')}</button>
        </footer>
      </div>
    </div>
  );
}
