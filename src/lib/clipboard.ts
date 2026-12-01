/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import type { CableEdge, DeviceNode } from '../types';
import { formatCableNo, maxCableNum } from './graph';

/** 복사한 장비와 그 사이 케이블 (같은 창 안에서 문서를 바꿔도 유지) */
export interface Clip {
  nodes: DeviceNode[];
  edges: CableEdge[];
}

let clip: Clip | null = null;
let pasteCount = 0;

export const hasClip = () => !!clip && clip.nodes.length > 0;

/** 선택한 장비 + 양 끝이 모두 선택된 케이블을 복사 */
export function copySelection(nodes: DeviceNode[], edges: CableEdge[]): number {
  const picked = nodes.filter((n) => n.selected);
  if (picked.length === 0) return 0;
  const ids = new Set(picked.map((n) => n.id));
  clip = {
    nodes: structuredClone(picked.map(({ id, type, position, data }) => ({ id, type, position, data }))),
    edges: structuredClone(
      edges
        .filter((e) => ids.has(e.source) && ids.has(e.target))
        .map(({ id, source, sourceHandle, target, targetHandle, data }) => ({ id, source, sourceHandle, target, targetHandle, data })),
    ),
  };
  pasteCount = 0;
  return picked.length;
}

const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** 붙여넣을 장비·케이블 생성: 새 id, 위치 조금씩 이동, 케이블 번호 새로 매김. 결과는 선택 상태 */
export function buildPaste(existingEdges: CableEdge[], cableFloor = 0): Clip | null {
  if (!clip) return null;
  pasteCount += 1;
  const offset = 40 * pasteCount;
  const idMap = new Map<string, string>();
  const nodes = clip.nodes.map((n) => {
    const id = uid('n');
    idMap.set(n.id, id);
    const copy = structuredClone(n);
    // 실물 한 대에만 해당하는 정보는 복사하지 않음 (랙 자리 겹침, 시리얼·자산번호·IP 중복 방지)
    const data = { ...copy.data, rackId: null, rackU: null, serial: '', assetNo: '', ip: '' };
    return { ...copy, data, id, position: { x: n.position.x + offset, y: n.position.y + offset }, selected: true };
  });
  let no = maxCableNum(existingEdges, cableFloor);
  const edges = clip.edges.map((e) => {
    no += 1;
    return {
      ...structuredClone(e),
      id: uid('e'),
      source: idMap.get(e.source)!,
      target: idMap.get(e.target)!,
      selected: true,
      data: { ...structuredClone(e.data!), cableNo: formatCableNo(no) },
    };
  });
  return { nodes, edges };
}
