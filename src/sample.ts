/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
import { signalDef } from './signals';
import { makeNode } from './templates';
import { DOC_VERSION, emptyMeta, type CableEdge, type DeviceNode, type DiagramDoc, type Signal } from './types';
import { tr } from './i18n';

let n = 0;
function cable(source: string, sourceHandle: string, target: string, targetHandle: string, signal: Signal, lengthM: number, cableType?: string): CableEdge {
  n += 1;
  const def = signalDef(signal);
  return {
    id: `e${n}`,
    source,
    sourceHandle,
    target,
    targetHandle,
    data: {
      cableNo: `C-${String(n).padStart(3, '0')}`,
      signal,
      cableType: cableType ?? def.cableTypes[0] ?? '',
      connectorA: def.connector,
      connectorB: def.connector,
      lengthM,
      note: '',
    },
  };
}

const DISPLAY_X = 1080;

export function sampleDiagram(): DiagramDoc {
  n = 0;
  const nodes: DeviceNode[] = [
    makeNode('media-player', 'mp1', 0, 0, { name: tr('미디어 플레이어 A'), location: tr('장비실'), rackId: 'rack1', rackU: 40, heightU: 1 }),
    makeNode('media-player', 'mp2', 0, 130, { name: tr('미디어 플레이어 B'), location: tr('장비실'), rackId: 'rack1', rackU: 39, heightU: 1 }),
    makeNode('pc', 'pc1', 0, 260, { location: tr('관제실') }),
    makeNode('camera', 'cam1', 0, 430, { name: tr('홀 카메라'), location: tr('메인홀 천장') }),
    makeNode('sdi-hdmi', 'cv1', 260, 420, { location: tr('장비실'), rackId: 'rack1', rackU: 37, heightU: 1 }),
    makeNode('matrix', 'mx1', 520, 60, { location: tr('장비실'), rackId: 'rack1', rackU: 34, heightU: 2 }),
    makeNode('wall-controller', 'wc1', 800, 0, { location: tr('장비실'), rackId: 'rack1', rackU: 30, heightU: 3 }),
    makeNode('monitor', 'mon1', 800, 420, { location: tr('관제실') }),
    makeNode('switch', 'sw1', 520, 470, { location: tr('장비실'), rackId: 'rack2', rackU: 22, heightU: 1 }),
    ...Array.from({ length: 6 }, (_, i) =>
      makeNode('display', `lcd${i + 1}`, DISPLAY_X + (i % 2) * 220, Math.floor(i / 2) * 120, {
        name: `LCD #${i + 1}`,
        location: tr('메인홀 월 {0}행 {1}열', { 0: Math.floor(i / 2) + 1, 1: (i % 2) + 1 }),
        pageId: 'p2',
      }),
    ),
  ].map((n) => (n.data.pageId ? n : { ...n, data: { ...n.data, pageId: 'p1' } }));

  const edges: CableEdge[] = [
    cable('mp1', 'out-hdmi-1', 'mx1', 'in-hdmi-1', 'HDMI', 2),
    cable('mp2', 'out-hdmi-1', 'mx1', 'in-hdmi-2', 'HDMI', 2),
    cable('pc1', 'out-hdmi-1', 'mx1', 'in-hdmi-3', 'HDMI', 15, tr('광 HDMI (AOC)')),
    cable('cam1', 'out-sdi-1', 'cv1', 'in-sdi-1', 'SDI', 40),
    cable('cv1', 'out-hdmi-1', 'mx1', 'in-hdmi-4', 'HDMI', 1),
    cable('mx1', 'out-hdmi-1', 'wc1', 'in-hdmi-1', 'HDMI', 1),
    cable('mx1', 'out-hdmi-2', 'wc1', 'in-hdmi-2', 'HDMI', 1),
    cable('mx1', 'out-hdmi-4', 'mon1', 'in-hdmi-1', 'HDMI', 15, tr('광 HDMI (AOC)')),
    cable('pc1', 'out-dp-1', 'mon1', 'in-dp-1', 'DP', 3),
    ...Array.from({ length: 6 }, (_, i) => cable('wc1', `out-hdmi-${i + 1}`, `lcd${i + 1}`, 'in-hdmi-1', 'HDMI', 10)),
    cable('mx1', 'out-lan-1', 'sw1', 'in-lan-1', 'LAN', 1, 'CAT6'),
    cable('wc1', 'out-lan-1', 'sw1', 'in-lan-2', 'LAN', 1, 'CAT6'),
    cable('pc1', 'out-lan-1', 'sw1', 'in-lan-3', 'LAN', 15, 'CAT6'),
  ];

  return {
    version: DOC_VERSION,
    title: tr('메인홀 비디오월 배선도'),
    meta: { ...emptyMeta(), drawingNo: 'AV-001', site: tr('메인홀') },
    pages: [
      { id: 'p1', name: tr('장비실') },
      { id: 'p2', name: tr('메인홀 비디오월') },
    ],
    zones: [],
    notes: [],
    specs: [],
    scenes: [],
    racks: [
      { id: 'rack1', name: tr('랙1'), location: tr('장비실'), heightU: 42 },
      { id: 'rack2', name: tr('랙2'), location: tr('장비실'), heightU: 24 },
    ],
    nodes,
    edges,
  };
}
