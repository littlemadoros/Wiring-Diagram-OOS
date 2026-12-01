/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 주석용 기호 15종 (100×100 좌표). 색은 SVG 속성으로 직접 지정해 PNG·SVG·PDF에서 그대로 나오게 함.
 * 경고류는 노란 삼각형 고정색, 전기 기호는 주석 색(color)을 따름.
 */
import type { ReactNode } from 'react';
import { tr } from '../i18n';

export interface SymbolDef {
  id: string;
  label: string;
  /** 주석 색을 따르는지 */
  tinted: boolean;
  draw: (c: string) => ReactNode;
}

const triangle = (inner: ReactNode) => (
  <>
    <path d="M50 6 L96 90 L4 90 Z" fill="#facc15" stroke="#111827" strokeWidth="6" strokeLinejoin="round" />
    {inner}
  </>
);
const circle = (fill: string, inner: ReactNode) => (
  <>
    <circle cx="50" cy="50" r="44" fill={fill} stroke="#111827" strokeWidth="4" />
    {inner}
  </>
);

export const SYMBOLS: SymbolDef[] = [
  { id: 'warning', label: tr('경고'), tinted: false, draw: () => triangle(<><rect x="45" y="32" width="10" height="34" rx="3" fill="#111827" /><circle cx="50" cy="77" r="5.5" fill="#111827" /></>) },
  { id: 'shock', label: tr('감전 주의'), tinted: false, draw: () => triangle(<path d="M56 28 L36 60 L50 60 L42 84 L66 50 L52 50 L60 28 Z" fill="#111827" />) },
  { id: 'hot', label: tr('고온 주의'), tinted: false, draw: () => triangle(<g fill="none" stroke="#111827" strokeWidth="5" strokeLinecap="round"><path d="M36 80 C30 70 42 62 36 50 C32 42 38 36 38 36" /><path d="M50 80 C44 70 56 62 50 50 C46 42 52 36 52 36" /><path d="M64 80 C58 70 70 62 64 50 C60 42 66 36 66 36" /></g>) },
  { id: 'esd', label: tr('정전기 주의'), tinted: false, draw: () => triangle(<><text x="50" y="76" textAnchor="middle" fontSize="24" fontWeight="800" fill="#111827" fontFamily="Arial, sans-serif">ESD</text><path d="M30 48 L70 48" stroke="#111827" strokeWidth="4" /></>) },
  {
    id: 'ground', label: tr('접지'), tinted: true,
    draw: (c) => <g stroke={c} strokeWidth="7" strokeLinecap="round"><path d="M50 10 L50 50" /><path d="M20 50 L80 50" /><path d="M31 66 L69 66" /><path d="M42 82 L58 82" /></g>,
  },
  {
    id: 'pe', label: tr('보호접지 (PE)'), tinted: true,
    draw: (c) => <g stroke={c} strokeWidth="6" strokeLinecap="round" fill="none"><circle cx="50" cy="52" r="42" /><path d="M50 18 L50 48" /><path d="M26 48 L74 48" /><path d="M35 62 L65 62" /><path d="M44 76 L56 76" /></g>,
  },
  {
    id: 'fuse', label: tr('퓨즈'), tinted: true,
    draw: (c) => <g stroke={c} strokeWidth="6" fill="none" strokeLinecap="round"><rect x="24" y="34" width="52" height="32" rx="3" /><path d="M6 50 L94 50" /></g>,
  },
  {
    id: 'breaker', label: tr('차단기'), tinted: true,
    draw: (c) => <g stroke={c} strokeWidth="6" fill="none" strokeLinecap="round"><path d="M6 64 L32 64" /><path d="M32 64 L70 34" /><path d="M68 64 L94 64" /><path d="M62 56 L74 68 M74 56 L62 68" /></g>,
  },
  {
    id: 'power', label: tr('전원'), tinted: true,
    draw: (c) => <g stroke={c} strokeWidth="8" fill="none" strokeLinecap="round"><path d="M33 26 A32 32 0 1 0 67 26" /><path d="M50 10 L50 50" /></g>,
  },
  {
    id: 'lock', label: tr('잠금 (LOTO)'), tinted: false,
    draw: () => <><path d="M32 46 L32 32 A18 18 0 0 1 68 32 L68 46" fill="none" stroke="#111827" strokeWidth="8" /><rect x="20" y="44" width="60" height="46" rx="6" fill="#dc2626" stroke="#111827" strokeWidth="4" /><circle cx="50" cy="64" r="6" fill="#fff" /><rect x="47" y="66" width="6" height="14" fill="#fff" /></>,
  },
  { id: 'prohibited', label: tr('금지'), tinted: false, draw: () => <><circle cx="50" cy="50" r="40" fill="#fff" stroke="#dc2626" strokeWidth="12" /><path d="M22 22 L78 78" stroke="#dc2626" strokeWidth="12" /></> },
  { id: 'info', label: tr('안내'), tinted: false, draw: () => circle('#2563eb', <><circle cx="50" cy="28" r="7" fill="#fff" /><rect x="43" y="42" width="14" height="36" rx="3" fill="#fff" /></>) },
  { id: 'ok', label: tr('정상'), tinted: false, draw: () => circle('#16a34a', <path d="M28 52 L44 68 L74 34" fill="none" stroke="#fff" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />) },
  { id: 'ng', label: tr('불량'), tinted: false, draw: () => circle('#dc2626', <path d="M32 32 L68 68 M68 32 L32 68" stroke="#fff" strokeWidth="10" strokeLinecap="round" />) },
  {
    id: 'pin', label: tr('점검 위치'), tinted: false,
    draw: () => <><path d="M50 96 C40 74 18 58 18 38 A32 32 0 0 1 82 38 C82 58 60 74 50 96 Z" fill="#f97316" stroke="#111827" strokeWidth="4" /><circle cx="50" cy="38" r="12" fill="#fff" /></>,
  },
];

export const symbolDef = (id?: string) => SYMBOLS.find((s) => s.id === id) ?? SYMBOLS[0];

export function SymbolSvg({ id, color = '#111827', size }: { id?: string; color?: string; size?: number }) {
  const def = symbolDef(id);
  return (
    <svg viewBox="0 0 100 100" width={size ?? '100%'} height={size ?? '100%'} preserveAspectRatio="xMidYMid meet" aria-label={def.label}>
      {def.draw(color)}
    </svg>
  );
}
