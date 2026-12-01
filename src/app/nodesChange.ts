/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * React Flow 노드 변경 이벤트 나누기.
 * 연결 기호·구역·주석·배경은 장비 상태가 아닌 따로 있는 상태에 반영하고, 나머지만 장비 쪽으로 넘김
 */
import { rescaleOnResize } from '../lib/scale';
import type { NodeChange } from '@xyflow/react';
import type { Dispatch, SetStateAction } from 'react';
import type { DeviceNode as DeviceNodeT, Note, Page, PageBackground, Zone } from '../types';
import type { Size } from './canvasView';
import { BG, NOTE, OFF, ZONE } from './util';

export interface LayerSetters {
  setStubSizes: Dispatch<SetStateAction<Record<string, Size>>>;
  setZones: Dispatch<SetStateAction<Zone[]>>;
  setZoneSel: Dispatch<SetStateAction<string | null>>;
  setNotes: Dispatch<SetStateAction<Note[]>>;
  setNoteSel: Dispatch<SetStateAction<string | null>>;
  setPages: Dispatch<SetStateAction<Page[]>>;
  setBgSel: Dispatch<SetStateAction<boolean>>;
}

export function makeNodesChangeHandler(s: LayerSetters, onDeviceChanges: (changes: NodeChange<DeviceNodeT>[]) => void) {
  return (changes: NodeChange<DeviceNodeT>[]) => {
    const sizes: Record<string, Size> = {};
    for (const c of changes) {
      if (c.type === 'dimensions' && c.id.startsWith(OFF) && c.dimensions) sizes[c.id] = c.dimensions;
    }
    if (Object.keys(sizes).length) {
      s.setStubSizes((prev) => {
        const changed = Object.entries(sizes).some(([k, v]) => prev[k]?.width !== v.width || prev[k]?.height !== v.height);
        return changed ? { ...prev, ...sizes } : prev;
      });
    }
    // 구역 상자: 이동·크기·선택·삭제를 구역 상태에 반영
    const zoneChanges = changes.filter((c) => 'id' in c && String(c.id).startsWith(ZONE));
    if (zoneChanges.length) {
      s.setZones((zs) => {
        let next = zs;
        for (const c of zoneChanges) {
          const id = String((c as { id: string }).id).slice(ZONE.length);
          if (c.type === 'position' && c.position) next = next.map((z) => (z.id === id ? { ...z, x: Math.round(c.position!.x), y: Math.round(c.position!.y) } : z));
          if (c.type === 'dimensions' && c.dimensions && c.setAttributes)
            next = next.map((z) => (z.id === id ? { ...z, w: Math.round(c.dimensions!.width), h: Math.round(c.dimensions!.height) } : z));
          if (c.type === 'remove') next = next.filter((z) => z.id !== id);
        }
        return next;
      });
      for (const c of zoneChanges) {
        if (c.type === 'select') s.setZoneSel((cur) => (c.selected ? c.id.slice(ZONE.length) : cur === c.id.slice(ZONE.length) ? null : cur));
      }
    }
    // 주석: 구역과 같은 방식
    const noteChanges = changes.filter((c) => 'id' in c && String(c.id).startsWith(NOTE));
    if (noteChanges.length) {
      const changed = noteChanges.some((c) => c.type === 'remove' || (c.type === 'position' && c.position) || (c.type === 'dimensions' && c.dimensions && c.setAttributes));
      if (changed)
        s.setNotes((ns) => {
          let next = ns;
          for (const c of noteChanges) {
            const id = String((c as { id: string }).id).slice(NOTE.length);
            if (c.type === 'position' && c.position) {
              const x = Math.round(c.position.x);
              const y = Math.round(c.position.y);
              next = next.map((n) => (n.id === id && (n.x !== x || n.y !== y) ? { ...n, x, y } : n));
            }
            if (c.type === 'dimensions' && c.dimensions && c.setAttributes) {
              const w = Math.round(c.dimensions.width);
              const h = Math.round(c.dimensions.height);
              next = next.map((n) => (n.id === id && (n.w !== w || n.h !== h) ? { ...n, w, h } : n));
            }
            if (c.type === 'remove') next = next.filter((n) => n.id !== id);
          }
          return next;
        });
      for (const c of noteChanges) {
        if (c.type === 'select') s.setNoteSel((cur) => (c.selected ? c.id.slice(NOTE.length) : cur === c.id.slice(NOTE.length) ? null : cur));
        if (c.type === 'remove') s.setNoteSel((cur) => (cur === c.id.slice(NOTE.length) ? null : cur));
      }
    }
    // 배경 이미지: 페이지에 저장
    for (const c of changes) {
      if (!('id' in c) || !String(c.id).startsWith(BG)) continue;
      const pid = String(c.id).slice(BG.length);
      const patchBg = (patch: Partial<PageBackground> | null) =>
        s.setPages((ps) =>
          ps.map((p) => {
            if (p.id !== pid || !p.bg) return p;
            if (patch === null) {
              const { bg: _drop, ...rest } = p;
              return rest;
            }
            const next = { ...p.bg, ...rescaleOnResize(p.bg, patch) };
            return next.x === p.bg.x && next.y === p.bg.y && next.w === p.bg.w && next.h === p.bg.h ? p : { ...p, bg: next };
          }),
        );
      if (c.type === 'position' && c.position) patchBg({ x: Math.round(c.position.x), y: Math.round(c.position.y) });
      if (c.type === 'dimensions' && c.dimensions && c.setAttributes) patchBg({ w: Math.round(c.dimensions.width), h: Math.round(c.dimensions.height) });
      if (c.type === 'select') s.setBgSel(c.selected);
      if (c.type === 'remove') {
        patchBg(null);
        s.setBgSel(false);
      }
    }
    const rest = changes.filter((c) => !('id' in c) || (!String(c.id).startsWith(OFF) && !String(c.id).startsWith(ZONE) && !String(c.id).startsWith(NOTE) && !String(c.id).startsWith(BG)));
    if (rest.length) onDeviceChanges(rest);
  };
}
