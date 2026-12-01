/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 자동 정렬: ELK layered 레이아웃 (신호가 왼쪽 → 오른쪽으로 흐르도록 배치)
 * 입력 포트는 왼쪽(WEST), 출력 포트는 오른쪽(EAST), 포트 순서는 그대로 유지.
 */
import ELK from 'elkjs/lib/elk.bundled.js';
import { portSide, type CableEdge, type DeviceNode } from '../types';
import { pinPosition, showsPanel } from './panel';

const elk = new ELK();

export async function autoLayout(nodes: DeviceNode[], edges: CableEdge[]): Promise<Map<string, { x: number; y: number }>> {
  const portKey = (nodeId: string, portId?: string | null) => `${nodeId}::${portId}`;
  const known = new Set(nodes.flatMap((n) => n.data.ports.map((p) => portKey(n.id, p.id))));

  const graph = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.layered.spacing.nodeNodeBetweenLayers': '110',
      'elk.spacing.nodeNode': '36',
      'elk.layered.spacing.edgeNodeBetweenLayers': '24',
      'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
      'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
      'elk.separateConnectedComponents': 'true',
      'elk.spacing.componentComponent': '60',
    },
    children: nodes.map((n) => {
      // 사진 보기 장비: 포트는 사진 위 위치에서 가장 가까운 쪽으로
      if (showsPanel(n.data)) {
        const pins = n.data.panel!.pins;
        const SIDE = { left: 'WEST', right: 'EAST', top: 'NORTH', bottom: 'SOUTH' } as const;
        return {
          id: n.id,
          width: n.measured?.width ?? 420,
          height: n.measured?.height ?? 300,
          layoutOptions: { 'elk.portConstraints': 'FIXED_SIDE' },
          ports: n.data.ports.map((p) => ({
            id: portKey(n.id, p.id),
            width: 8,
            height: 8,
            layoutOptions: { 'elk.port.side': pins[p.id] ? SIDE[pinPosition(pins[p.id])] : portSide(p) === 'right' ? 'EAST' : 'WEST' },
          })),
        };
      }
      let inIdx = 0;
      let outIdx = 0;
      return {
        id: n.id,
        width: n.measured?.width ?? 180,
        height: n.measured?.height ?? 80,
        layoutOptions: { 'elk.portConstraints': 'FIXED_ORDER' },
        ports: n.data.ports.map((p) => {
          // ELK 포트 순서는 시계 방향: 오른쪽은 위→아래, 왼쪽은 아래→위
          const right = portSide(p) === 'right';
          const index = right ? outIdx++ : 1000 - inIdx++;
          return {
            id: portKey(n.id, p.id),
            width: 8,
            height: 8,
            layoutOptions: { 'elk.port.side': right ? 'EAST' : 'WEST', 'elk.port.index': String(index) },
          };
        }),
      };
    }),
    edges: edges
      .filter((e) => known.has(portKey(e.source, e.sourceHandle)) && known.has(portKey(e.target, e.targetHandle)))
      .map((e) => ({ id: e.id, sources: [portKey(e.source, e.sourceHandle)], targets: [portKey(e.target, e.targetHandle)] })),
  };

  const out = await elk.layout(graph);
  const snap = (v: number) => Math.round(v / 10) * 10;
  return new Map((out.children ?? []).map((c) => [c.id, { x: snap(c.x ?? 0), y: snap(c.y ?? 0) }]));
}
