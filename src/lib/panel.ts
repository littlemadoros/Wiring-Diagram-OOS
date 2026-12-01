/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 실물 포트 배치: 장비 사진 불러오기·축소, 포트 위치 → 연결선 방향 계산
 */
import { Position } from '@xyflow/react';
import type { DevicePanel, PanelPin, Port } from '../types';
import { openBytes } from './fileio';
import { tr } from '../i18n';

/** 사진 긴 변 최대 픽셀 (도면 파일 크기 제한용) */
const MAX_SIDE = 1600;
export const DEFAULT_PANEL_WIDTH = 420;

const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', bmp: 'image/bmp', gif: 'image/gif' };

/** 사진 파일 선택 → 축소한 data URL. 취소하면 null */
export async function pickPanelImage(title = tr('장비 사진 열기'), maxSide = MAX_SIDE): Promise<Pick<DevicePanel, 'image' | 'w' | 'h'> | null> {
  const f = await openBytes(title, 'image/*', [{ name: tr('사진'), extensions: Object.keys(MIME) }]);
  if (!f) return null;
  const ext = f.name.split('.').pop()?.toLowerCase() ?? 'png';
  const blob = new Blob([f.bytes as BlobPart], { type: MIME[ext] ?? 'image/png' });
  return shrinkImage(blob, maxSide);
}

/** 그림 파일 선택 → 축소한 data URL + 파일 이름 (배경 이미지용) */
export async function pickImageFile(title: string, maxSide = MAX_SIDE) {
  const f = await openBytes(title, 'image/*', [{ name: tr('그림'), extensions: Object.keys(MIME) }]);
  if (!f) return null;
  const ext = f.name.split('.').pop()?.toLowerCase() ?? 'png';
  const blob = new Blob([f.bytes as BlobPart], { type: MIME[ext] ?? 'image/png' });
  return { ...(await shrinkImage(blob, maxSide)), name: f.name.split(/[\\/]/).pop() ?? f.name };
}

export async function shrinkImage(blob: Blob, maxSide = MAX_SIDE): Promise<Pick<DevicePanel, 'image' | 'w' | 'h'>> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error(tr('사진을 읽을 수 없습니다. PNG·JPG 파일인지 확인하세요.')));
      i.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    // 사진은 JPEG가 훨씬 작음. 도면·선화(PNG)는 글자가 뭉개지지 않도록 PNG 유지
    const png = blob.type === 'image/png' ? canvas.toDataURL('image/png') : '';
    const jpg = canvas.toDataURL('image/jpeg', 0.85);
    return { image: png && png.length < jpg.length * 1.5 ? png : jpg, w, h };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 가장 가까운 사진 가장자리 쪽으로 연결선이 나가도록 */
export function pinPosition(pin: PanelPin): Position {
  const d = [
    [pin.x, Position.Left],
    [1 - pin.x, Position.Right],
    [pin.y, Position.Top],
    [1 - pin.y, Position.Bottom],
  ] as const;
  return [...d].sort((a, b) => a[0] - b[0])[0][1];
}

/** 사진 위에 놓인 포트 / 아직 안 놓인 포트 */
export function splitPorts(ports: Port[], panel: DevicePanel) {
  const placed = ports.filter((p) => panel.pins[p.id]);
  const rest = ports.filter((p) => !panel.pins[p.id]);
  return { placed, rest };
}

/** 사진 표시 중인 장비인지 */
export const showsPanel = (d: { panel?: DevicePanel; panelView?: boolean }) => !!(d.panelView && d.panel);

/** 사진 파일 크기(KB) 대략 */
export const imageKb = (dataUrl: string) => Math.round((dataUrl.length * 3) / 4 / 1024);

/** 포트 이름에서 짧은 표시: 앞 번호 (예: "38 ETH0" → "38"), 번호가 없으면 첫 단어 */
export function shortLabel(name: string) {
  const m = name.match(/^([A-Za-z]{0,3}\d+)\b/);
  return m ? m[1] : name.split(/\s+/)[0];
}

export type LabelMode = 'name' | 'short' | 'none';
/** 예전 파일(true/false)도 받음 */
export function labelMode(panel: DevicePanel): LabelMode {
  const v = panel.labels as unknown;
  if (v === false || v === 'none') return 'none';
  if (v === 'short') return 'short';
  return 'name';
}
