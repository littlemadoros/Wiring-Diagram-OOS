/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/** 편집 화면 공용 도우미 */

/** React Flow 노드 id 머리말: 상태에 없는 표시용 노드 (연결 기호·구역·배경·주석) */
export const OFF = 'off:';
export const ZONE = 'zone:';
export const BG = 'bg:';
export const NOTE = 'note:';

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

/** 입력칸에 커서가 있는지 (있으면 단축키를 글자 편집에 양보) */
export const isTyping = () => {
  const a = document.activeElement as HTMLElement | null;
  return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable);
};

export const PREF_MISMATCH = 'wiring-diagram:allow-mismatch';
export const readPref = (k: string) => {
  try {
    return localStorage.getItem(k) === '1';
  } catch {
    return false;
  }
};
export const writePref = (k: string, on: boolean) => {
  try {
    localStorage.setItem(k, on ? '1' : '0');
  } catch {
    /* 무시 */
  }
};

/** 좌·우·하단 바 접기 상태 (이 PC·이 브라우저에만) */
export interface PanelState { left: boolean; right: boolean; bottom?: boolean }
const PANELS_KEY = 'wiring-diagram:panels';
export const readPanels = (): PanelState & { bottom: boolean } => {
  try {
    const v = JSON.parse(localStorage.getItem(PANELS_KEY) ?? '{}');
    return { left: v.left === true, right: v.right === true, bottom: v.bottom === true };
  } catch {
    return { left: false, right: false, bottom: false };
  }
};
export const writePanels = (p: PanelState) => {
  try {
    localStorage.setItem(PANELS_KEY, JSON.stringify(p));
  } catch {
    /* 무시 */
  }
};
