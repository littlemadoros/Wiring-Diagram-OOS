/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import type { DeviceNode, Rack } from '../types';
import { tr } from '../i18n';

export const DEFAULT_RACK_U = 42;

export const heightOf = (n: DeviceNode) => Math.max(1, Math.round(n.data.heightU ?? 1));

/** 랙에 놓인 장비들 */
export const devicesIn = (rackId: string, nodes: DeviceNode[]) =>
  nodes.filter((n) => n.data.rackId === rackId && n.data.rackU != null);

/** [uStart, uStart+h-1] 자리에 놓을 수 있는지: 범위 안 + 다른 장비와 겹치지 않음 */
export function canPlace(rack: Rack, uStart: number, h: number, nodes: DeviceNode[], ignoreId?: string): { ok: true } | { ok: false; reason: string } {
  if (uStart < 1 || uStart + h - 1 > rack.heightU) return { ok: false, reason: tr('{0}은(는) {1}U입니다', { 0: rack.name, 1: rack.heightU }) };
  const hit = devicesIn(rack.id, nodes).find((n) => {
    if (n.id === ignoreId) return false;
    const s = n.data.rackU!;
    const e = s + heightOf(n) - 1;
    return uStart <= e && s <= uStart + h - 1;
  });
  return hit ? { ok: false, reason: tr('\'{0}\'와(과) 자리가 겹칩니다', { 0: hit.data.name }) } : { ok: true };
}

/** 위에서부터 비어 있는 첫 자리 (없으면 null) */
export function findFreeU(rack: Rack, h: number, nodes: DeviceNode[], ignoreId?: string) {
  for (let u = rack.heightU - h + 1; u >= 1; u--) if (canPlace(rack, u, h, nodes, ignoreId).ok) return u;
  return null;
}

/** 표시용: "랙1 U12" 또는 "랙1 U12–13" */
export function rackLabel(n: DeviceNode, racks: Rack[]) {
  const r = racks.find((x) => x.id === n.data.rackId);
  if (!r || n.data.rackU == null) return '';
  const s = n.data.rackU;
  const e = s + heightOf(n) - 1;
  return `${r.name} U${s}${e > s ? `–${e}` : ''}`;
}

/** 랙별 사용량 */
export function rackUsage(rack: Rack, nodes: DeviceNode[]) {
  const list = devicesIn(rack.id, nodes);
  const used = list.reduce((s, n) => s + heightOf(n), 0);
  const powerW = list.reduce((s, n) => s + (n.data.powerW ?? 0), 0);
  return { used, free: rack.heightU - used, count: list.length, powerW };
}

/** 랙 삭제/높이 변경 후 범위를 벗어난 장비의 랙 배치를 해제 */
export function unplaceInvalid(nodes: DeviceNode[], racks: Rack[]) {
  return nodes.map((n) => {
    if (!n.data.rackId) return n;
    const r = racks.find((x) => x.id === n.data.rackId);
    const ok = r && n.data.rackU != null && n.data.rackU >= 1 && n.data.rackU + heightOf(n) - 1 <= r.heightU;
    return ok ? n : { ...n, data: { ...n.data, rackId: null, rackU: null } };
  });
}

/**
 * 장비 내용(랙 높이)이 바뀐 뒤: 랙 범위를 넘거나 다른 장비와 겹치는 "바뀐 장비"의 랙 배치만 해제.
 * 해제한 대수도 돌려줌
 */
export function fixRackConflicts(nodes: DeviceNode[], changedIds: Set<string>, racks: Rack[]) {
  const before = new Map(nodes.map((n) => [n.id, !!n.data.rackId]));
  let out = unplaceInvalid(nodes, racks);
  out = out.map((n) => {
    if (!changedIds.has(n.id) || !n.data.rackId || n.data.rackU == null) return n;
    const rack = racks.find((x) => x.id === n.data.rackId);
    return rack && !canPlace(rack, n.data.rackU, heightOf(n), out, n.id).ok ? { ...n, data: { ...n.data, rackId: null, rackU: null } } : n;
  });
  const unracked = out.filter((n) => before.get(n.id) && !n.data.rackId).length;
  return { nodes: out, unracked };
}
