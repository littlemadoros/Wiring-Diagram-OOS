/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import type { Note, NoteKind } from '../types';
import { tr } from '../i18n';

export interface NoteKindDef {
  kind: NoteKind;
  label: string;
  icon: string;
  /** 새로 만들 때 기본값 */
  make: () => Omit<Note, 'id' | 'pageId' | 'x' | 'y'>;
}

export const NOTE_KINDS: NoteKindDef[] = [
  { kind: 'text', label: tr('글상자'), icon: 'T', make: () => ({ kind: 'text', w: 200, h: 60, text: tr('설명 글'), fontSize: 14 }) },
  { kind: 'callout', label: tr('말풍선'), icon: '💬', make: () => ({ kind: 'callout', w: 200, h: 90, text: tr('확인 사항'), tail: 'bottom' }) },
  { kind: 'arrow', label: tr('화살표'), icon: '→', make: () => ({ kind: 'arrow', w: 160, h: 30, color: '#dc2626', head: 'end' }) },
  { kind: 'line', label: tr('선'), icon: '─', make: () => ({ kind: 'line', w: 160, h: 20 }) },
  { kind: 'rect', label: tr('사각형'), icon: '▭', make: () => ({ kind: 'rect', w: 240, h: 160, color: '#64748b', dashed: true }) },
  { kind: 'roundrect', label: tr('둥근 사각형'), icon: '▢', make: () => ({ kind: 'roundrect', w: 240, h: 160, color: '#2563eb' }) },
  { kind: 'ellipse', label: tr('원'), icon: '◯', make: () => ({ kind: 'ellipse', w: 140, h: 140, color: '#dc2626' }) },
  { kind: 'symbol', label: tr('기호'), icon: '⚠', make: () => ({ kind: 'symbol', w: 56, h: 56, symbol: 'warning' }) },
  { kind: 'image', label: tr('그림'), icon: '🖼', make: () => ({ kind: 'image', w: 240, h: 160 }) },
];
