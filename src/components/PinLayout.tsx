/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { pinGrid } from '../lib/connectors';
import type { ConnectorInfo, PinDef } from '../types';
import { tr } from '../i18n';

const COLORS: [RegExp, string][] = [
  [/녹황|green.?yellow|gn.?ye/i, 'repeating-linear-gradient(45deg,#16a34a 0 4px,#facc15 4px 8px)'],
  [/빨|적|red|rd\b/i, '#dc2626'],
  [/검|흑|black|bk\b/i, '#111827'],
  [/흰|백|white|wh\b/i, '#f8fafc'],
  [/초록|녹|green|gn\b/i, '#16a34a'],
  [/파랑|청|blue|bu\b/i, '#2563eb'],
  [/주황|orange|og\b/i, '#ea580c'],
  [/갈|brown|bn\b/i, '#7c4a1e'],
  [/노랑|황|yellow|ye\b/i, '#facc15'],
  [/보라|자|violet|purple|vt\b/i, '#7c3aed'],
  [/회|gray|grey|gy\b/i, '#9ca3af'],
  [/분홍|pink|pk\b/i, '#ec4899'],
];

/** 선 색 이름 → 화면 색 ("흰/주황" 같은 줄무늬도) */
export function wireCss(name?: string): string | null {
  if (!name) return null;
  const parts = name.split(/[/·,]/).map((x) => x.trim()).filter(Boolean);
  const css = parts.map((p) => COLORS.find(([re]) => re.test(p))?.[1]).filter((x): x is string => !!x);
  if (!css.length) return null;
  if (css.length === 1) return css[0];
  return `repeating-linear-gradient(45deg,${css[0]} 0 4px,${css[1]} 4px 8px)`;
}

export function WireSwatch({ name }: { name?: string }) {
  const bg = wireCss(name);
  return bg ? <i className="wire-sw" style={{ background: bg }} title={name} /> : null;
}

/** 커넥터 정면 핀 배치 (행·열 순서대로 핀 번호를 채움) */
export default function PinLayout({ pins, info, title }: { pins: PinDef[]; info?: ConnectorInfo; title?: string }) {
  const { rows, cols } = pinGrid(pins.length, info);
  const cells = Array.from({ length: rows * cols }, (_, i) => pins[i]);
  return (
    <figure className="pinlayout">
      <figcaption>
        {title ?? tr('핀 배치')} <small className="muted">{tr('정면 · {0}×{1}{2}', { 0: rows, 1: cols, 2: info?.gender === 'M' ? tr(' · 수') : info?.gender === 'F' ? tr(' · 암') : '' })}</small>
      </figcaption>
      <div className="pinlayout__grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(34px, 1fr))` }}>
        {cells.map((p, i) => (
          <div key={i} className={`pinlayout__cell ${p ? '' : 'is-empty'} ${p && !p.name ? 'is-free' : ''}`} title={p ? `${p.pin} ${p.name}${p.wire ? ` · ${p.wire}` : ''}` : ''}>
            {p && (
              <>
                <b>{p.pin}</b>
                <span>{p.name || '—'}</span>
                <WireSwatch name={p.wire} />
              </>
            )}
          </div>
        ))}
      </div>
      {pins.length > rows * cols && <p className="muted">{tr('핀 {0}개 중 {1}개만 그림에 표시 (행·열 확인)', { 0: pins.length, 1: rows * cols })}</p>}
    </figure>
  );
}
