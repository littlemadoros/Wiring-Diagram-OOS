/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { DeviceTemplate } from '../templates';
import { tr } from '../i18n';

interface Props {
  mode: 'add' | 'swap';
  templates: DeviceTemplate[];
  /** 캔버스 영역 기준 좌표 */
  x: number;
  y: number;
  onPick: (t: DeviceTemplate) => void;
  onClose: () => void;
}

/** 장비 검색 팝업: 이름·모델·분류로 찾아 Enter */
export default function QuickAdd({ mode, templates, x, y, onPick, onClose }: Props) {
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  const items = useMemo(() => {
    const tokens = q.toLowerCase().split(/\s+/).filter(Boolean);
    // 이름에 맞으면 먼저, 다음 모델, 마지막 분류
    const score = (t: DeviceTemplate) =>
      tokens.reduce((s, k) => s + (t.defaults.name.toLowerCase().includes(k) ? 0 : t.defaults.model.toLowerCase().includes(k) ? 1 : 2), 0);
    return templates
      .filter((t) => {
        const hay = `${t.label ?? ""} ${t.defaults.name} ${t.defaults.model} ${t.defaults.partNo ?? ""} ${t.category} ${tr(t.category)}`.toLowerCase();
        return tokens.every((k) => hay.includes(k));
      })
      .map((t, i) => ({ t, s: score(t), i }))
      .sort((a, b) => a.s - b.s || a.i - b.i)
      .map((x) => x.t);
  }, [q, templates]);

  useEffect(() => setIdx(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' });
  }, [idx]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIdx((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const t = items.at(idx);
      if (t) onPick(t);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <>
      <div className="quick__backdrop" onMouseDown={onClose} />
      <div className="quick" style={{ left: x, top: y }} role="dialog" aria-label={mode === 'add' ? tr('장비 추가') : tr('장비 교체')}>
        <div className="quick__title">{mode === 'add' ? tr('장비 추가') : tr('교체할 모델 선택')}</div>
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder={tr('이름, 모델, 분류로 검색')} />
        <ul ref={listRef}>
          {items.length === 0 && <li className="quick__empty">{tr('찾는 장비가 없습니다')}</li>}
          {items.map((t, i) => (
            <li key={t.key} className={i === idx ? 'is-active' : ''} onMouseEnter={() => setIdx(i)} onMouseDown={(e) => { e.preventDefault(); onPick(t); }}>
              <span className={`palette__icon ${t.user ? 'is-user' : ''}`}>{t.icon}</span>
              <span className="quick__text"><b>{t.label ?? t.defaults.name}</b><small>{tr('{0}{1} · {2} · {3}포트', { 0: t.category, 1: t.badge ? ` ${t.badge}` : "", 2: t.defaults.model, 3: t.defaults.ports.length })}</small></span>
            </li>
          ))}
        </ul>
        <div className="quick__hint">{tr('↑↓ 이동 · Enter {0} · Esc 닫기', { 0: mode === 'add' ? tr('추가') : tr('교체') })}</div>
      </div>
    </>
  );
}
