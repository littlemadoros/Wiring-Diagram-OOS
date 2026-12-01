/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 사용자 장비 템플릿 (내 장비).
 * 데스크톱: 사용자 데이터 폴더의 templates.json / 브라우저: localStorage
 * 템플릿 파일(.json)로 내보내서 다른 PC와 공유할 수 있습니다.
 */
import { USER_CATEGORY, type DeviceTemplate } from '../templates';
import type { DeviceNode } from '../types';
import { desktop } from './fileio';
import { tr } from '../i18n';

const LS_KEY = 'wiring-diagram:templates:v1';
const FILE_KIND = 'wiring-diagram-templates';

interface TemplateFile {
  kind: typeof FILE_KIND;
  version: 1;
  templates: DeviceTemplate[];
}

export async function loadUserTemplates(): Promise<DeviceTemplate[]> {
  try {
    const raw = desktop ? await desktop.readLibrary() : localStorage.getItem(LS_KEY);
    return raw ? parseTemplateFile(raw) : [];
  } catch {
    return [];
  }
}

/** 변환 전에 템플릿 원본 백업 → 사본 위치 설명 */
export async function backupUserTemplates(suffix: string): Promise<string | null> {
  try {
    if (desktop) return (await desktop.backupLibrary?.(suffix)) ?? null;
    const raw = localStorage.getItem(LS_KEY);
    if (raw && !localStorage.getItem(`${LS_KEY}:${suffix}`)) localStorage.setItem(`${LS_KEY}:${suffix}`, raw);
    return raw ? tr('브라우저 저장소 ({0})', { 0: suffix }) : null;
  } catch {
    return null;
  }
}

export async function saveUserTemplates(list: DeviceTemplate[]) {
  const text = templatesToFile(list);
  if (desktop) await desktop.writeLibrary(text);
  else localStorage.setItem(LS_KEY, text);
}

export function templatesToFile(list: DeviceTemplate[]) {
  const file: TemplateFile = { kind: FILE_KIND, version: 1, templates: list };
  return JSON.stringify(file, null, 2);
}

export function parseTemplateFile(content: string): DeviceTemplate[] {
  const raw = JSON.parse(content) as Partial<TemplateFile>;
  if (raw.kind !== FILE_KIND || !Array.isArray(raw.templates)) throw new Error(tr('장비 템플릿 파일이 아닙니다.'));
  return raw.templates
    .filter((t) => t && t.defaults && Array.isArray(t.defaults.ports))
    .map((t) => ({ ...t, user: true, category: USER_CATEGORY, icon: t.icon || '★' }));
}

/** 캔버스의 장비 → 템플릿 (설치 위치는 빼고 저장) */
export function templateFromNode(node: DeviceNode): DeviceTemplate {
  const { name, model, ports, panel, panelView } = node.data;
  // 기종 공통 항목은 모두 (전원·접지·랙 U·펌웨어·단자대·하네스 포함), 장비마다 다른 항목(위치·자산번호·시리얼·IP·랙 위치)은 빼고
  const extra: Partial<DeviceNode['data']> = {};
  for (const f of ['partNo', 'powerW', 'firmware', 'passthrough', 'ground', 'terminal', 'harness', 'harnessWires', 'heightU'] as const) {
    const v = node.data[f];
    if (v != null && v !== '' && v !== false && !(Array.isArray(v) && v.length === 0)) (extra as Record<string, unknown>)[f] = structuredClone(v);
  }
  return {
    key: `user-${Date.now().toString(36)}`,
    category: USER_CATEGORY,
    icon: '★',
    user: true,
    defaults: { category: USER_CATEGORY, name, model, ports: structuredClone(ports), ...extra, ...(panel ? { panel: structuredClone(panel), panelView: !!panelView } : {}) },
  };
}

/** 가져온 템플릿 합치기: 같은 이름+모델이면 덮어씀 */
export function mergeTemplates(current: DeviceTemplate[], incoming: DeviceTemplate[]) {
  const sig = (t: DeviceTemplate) => `${t.defaults.name}|${t.defaults.model}`;
  const map = new Map(current.map((t) => [sig(t), t]));
  for (const t of incoming) {
    const prev = map.get(sig(t));
    map.set(sig(t), { ...t, key: prev?.key ?? `user-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}` });
  }
  return [...map.values()];
}
