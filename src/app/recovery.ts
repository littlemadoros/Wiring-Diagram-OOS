/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 비정상 종료 대비 복구본: 마지막 작업 상태를 보관하고 시작할 때 되살림
 */
import { parseDoc } from '../lib/doc';
import { desktop } from '../lib/fileio';
import { sampleDiagram } from '../sample';
import type { DiagramDoc } from '../types';

const STORAGE_KEY = 'wiring-diagram:recovery:v3';

export interface Recovery { doc: DiagramDoc; filePath: string | null; fileName: string | null; dirty: boolean; libVer?: number | null }

/**
 * 비정상 종료 대비: 마지막 작업 상태를 복구.
 * 데스크톱은 사용자 데이터 폴더의 recovery.json (용량 제한 없음),
 * 브라우저는 localStorage (사진이 많으면 용량 초과로 보관 못 할 수 있음)
 */
export function readRecovery(): string | null {
  try {
    if (desktop) {
      const fromFile = desktop.readRecoverySync();
      if (fromFile) return fromFile;
      // 예전 버전(localStorage)에서 넘어온 경우 한 번만 사용
      const old = localStorage.getItem(STORAGE_KEY);
      localStorage.removeItem(STORAGE_KEY);
      return old;
    }
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function writeRecovery(text: string): boolean {
  try {
    if (desktop) {
      desktop.writeRecovery(text);
      return true;
    }
    localStorage.setItem(STORAGE_KEY, text);
    return true;
  } catch {
    // 용량 초과: 오래된 복구본이 남아 있으면 엉뚱한 내용이 복구되므로 지움
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* 무시 */
    }
    return false;
  }
}

export function loadInitial(): Recovery & { restored: boolean } {
  try {
    const raw = readRecovery();
    if (raw) {
      const r = JSON.parse(raw) as Recovery;
      return { ...r, doc: parseDoc(JSON.stringify(r.doc)), restored: !!r.dirty };
    }
  } catch {
    /* 복구본 손상 → 샘플로 시작 */
  }
  return { doc: sampleDiagram(), filePath: null, fileName: null, dirty: false, restored: false };
}
