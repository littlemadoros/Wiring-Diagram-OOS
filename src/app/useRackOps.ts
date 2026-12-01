/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 랙 추가·고치기·지우기, 장비 랙 배치
 */
import { canPlace, DEFAULT_RACK_U, devicesIn, findFreeU, heightOf, unplaceInvalid } from '../lib/racks';
import { trackOverrides } from '../lib/specs';
import type { DeviceNode as DeviceNodeT, Rack } from '../types';
import type { EditorState } from './editorState';
import { tr } from '../i18n';

export type RackOpsCtx = Pick<EditorState, 'racks' | 'setRacks' | 'nodes' | 'setNodes' | 'specPoolRef' | 'notify'>;

export function useRackOps(c: RackOpsCtx) {
  const { racks, setRacks, nodes, setNodes, specPoolRef, notify } = c;
  // ── 랙 ─────────────────────────────────────
  const addRack = () => {
    const n = racks.length + 1;
    setRacks((rs) => [...rs, { id: `r-${Date.now().toString(36)}`, name: tr('랙{0}', { 0: n }), location: '', heightU: DEFAULT_RACK_U }]);
  };

  const updateRack = (id: string, patch: Partial<Rack>) => {
    const next = racks.map((r) => (r.id === id ? { ...r, ...patch } : r));
    setRacks(next);
    if (patch.heightU != null) {
      const before = nodes.filter((n) => n.data.rackId === id).length;
      const after = unplaceInvalid(nodes, next);
      const lost = before - after.filter((n) => n.data.rackId === id).length;
      if (lost > 0) {
        setNodes(after);
        notify(tr('랙 높이를 벗어난 장비 {0}대를 랙에서 뺐습니다', { 0: lost }));
      }
    }
  };

  const deleteRack = (id: string) => {
    const r = racks.find((x) => x.id === id);
    const count = devicesIn(id, nodes).length;
    if (!r || !confirm(tr('\'{0}\'을(를) 삭제할까요?{1}', { 0: r.name, 1: count ? tr('\n들어 있는 장비 {0}대는 랙에서 빠집니다.', { 0: count }) : '' }))) return;
    setRacks((rs) => rs.filter((x) => x.id !== id));
    setNodes((ns) => ns.map((n) => (n.data.rackId === id ? { ...n, data: { ...n.data, rackId: null, rackU: null } } : n)));
  };

  /** 랙 배치. 실패하면 이유를 알리고 그대로 둠 */
  const placeDevice = (nodeId: string, rackId: string | null, uStart: number | null, h?: number): string | null => {
    const node = nodes.find((n) => n.id === nodeId);
    if (!node) return tr('장비 없음');
    const height = Math.max(1, Math.round(h ?? heightOf(node)));
    if (!rackId) {
      setNodes((ns) => ns.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, rackId: null, rackU: null, heightU: height, ...heightLink(n, height) } } : n)));
      return null;
    }
    const rack = racks.find((r) => r.id === rackId);
    if (!rack) return tr('랙 없음');
    const u = uStart ?? findFreeU(rack, height, nodes, nodeId);
    if (u == null) {
      notify(tr('{0}에 {1}U 빈 자리가 없습니다', { 0: rack.name, 1: height }));
      return 'no-space';
    }
    const check = canPlace(rack, u, height, nodes, nodeId);
    if (!check.ok) {
      notify(check.reason);
      return check.reason;
    }
    setNodes((ns) => ns.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, rackId, rackU: u, heightU: height, ...heightLink(n, height) } } : n)));
    return null;
  };
  /** 랙 높이(U)도 규격 항목: 규격과 다르게 바꾸면 "덮어씀"으로 */
  const heightLink = (n: DeviceNodeT, height: number) => {
    if (n.data.heightU === height) return {};
    const link = trackOverrides(n.data, { heightU: height }, specPoolRef.current);
    return link ? { spec: link } : {};
  };
  return { addRack, updateRack, deleteRack, placeDevice };
}
