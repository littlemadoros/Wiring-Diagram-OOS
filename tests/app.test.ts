/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/** 편집 화면에서 떼어 낸 순수 로직 (src/app) */
import { describe, expect, it } from 'vitest';
import type { Connection } from '@xyflow/react';
import { canConnect, newCable, normalizeConnection, reconcileCables } from '../src/app/connections';
import { bgViewNodes, buildOffPage, usedSignalsOf, zoneViewNodes } from '../src/app/canvasView';
import { makeNodesChangeHandler } from '../src/app/nodesChange';
import type { CableEdge, DeviceNode, Port } from '../src/types';

const dev = (id: string, ports: Port[], pageId = 'p1', x = 0): DeviceNode => ({ id, type: 'device', position: { x, y: 0 }, data: { name: id, model: '', location: '', category: '', ports, pageId } as DeviceNode['data'] });
const p = (id: string, dir: Port['dir'], signal: string): Port => ({ id, name: id, dir, signal });
const conn = (source: string, sourceHandle: string, target: string, targetHandle: string): Connection => ({ source, sourceHandle, target, targetHandle });

const pc = dev('pc', [p('h1', 'out', 'HDMI'), p('h2', 'out', 'HDMI'), p('lan', 'io', 'LAN')]);
const mon = dev('mon', [p('in', 'in', 'HDMI'), p('dp', 'in', 'DP')], 'p2', 500);
const tb = dev('tb', [p('t1', 'io', 'TERM')]);
const nodes = [pc, mon, tb];

describe('연결 규칙 (app/connections)', () => {
  it('입력 → 출력 방향으로 끌어도 출력 → 입력으로 정리', () => {
    const n = normalizeConnection(nodes, conn('mon', 'in', 'pc', 'h1'))!;
    expect([n.src.node, n.src.handle, n.dst.node, n.dst.handle]).toEqual(['pc', 'h1', 'mon', 'in']);
    expect(normalizeConnection(nodes, conn('pc', 'h1', 'pc', 'h2'))).toBeNull();
  });

  it('신호가 다르면 막고, 허용을 켜면 연결 · 입력 포트는 1개만', () => {
    expect(canConnect(nodes, [], conn('pc', 'h1', 'mon', 'dp'), false)).toBe(false);
    expect(canConnect(nodes, [], conn('pc', 'h1', 'mon', 'dp'), true)).toBe(true);
    const e = newCable(normalizeConnection(nodes, conn('pc', 'h1', 'mon', 'in'))!, [], 'e1');
    expect(canConnect(nodes, [e], conn('pc', 'h2', 'mon', 'in'), false)).toBe(false);
    // 단자대는 신호가 달라도, 여러 개도 됨
    expect(canConnect(nodes, [], conn('pc', 'lan', 'tb', 't1'), false)).toBe(true);
  });

  it('새 케이블: 다음 번호, 신호 기본 케이블, 단자대면 반대쪽 신호', () => {
    const e1 = newCable(normalizeConnection(nodes, conn('pc', 'h1', 'mon', 'in'))!, [], 'e1');
    expect(e1.data).toMatchObject({ signal: 'HDMI', cableType: 'HDMI 2.0' });
    const e2 = newCable(normalizeConnection(nodes, conn('pc', 'lan', 'tb', 't1'))!, [e1], 'e2');
    expect(e2.data!.signal).toBe('LAN');
    expect(e2.data!.cableNo).not.toBe(e1.data!.cableNo);
  });

  it('포트를 고치면: 지운 포트의 케이블은 빠지고, 신호가 바뀌면 따라감', () => {
    const e = newCable(normalizeConnection(nodes, conn('pc', 'h1', 'mon', 'in'))!, [], 'e1');
    expect(reconcileCables([e], nodes, 'pc', [p('h2', 'out', 'HDMI')], false)).toEqual([]);
    expect(reconcileCables([e], nodes, 'pc', [p('h1', 'out', 'DP')], false)).toEqual([]);
    expect(reconcileCables([e], nodes, 'pc', [p('h1', 'out', 'DP')], true)[0].data!.signal).toBe('DP');
  });
});

describe('화면 노드 만들기 (app/canvasView)', () => {
  const e: CableEdge = { id: 'c1', source: 'pc', sourceHandle: 'h1', target: 'mon', targetHandle: 'in', data: { cableNo: 'C-001', signal: 'HDMI', cableType: '', connectorA: '', connectorB: '', lengthM: null, note: '' } };

  it('다른 페이지로 가는 케이블 → 연결 기호, 케이블 끝은 기호로', () => {
    const r = buildOffPage([e], nodes, new Set(['pc', 'tb']), [{ id: 'p1', name: '1층' }, { id: 'p2', name: '2층' }], () => undefined, {});
    expect(r.stubs).toHaveLength(1);
    expect(r.stubs[0].data).toMatchObject({ dir: 'out', pageName: '2층', deviceName: 'mon', portName: 'in', targetNodeId: 'mon' });
    expect(r.remap.get('c1')).toEqual({ target: 'off:c1', targetHandle: 'in' });
  });

  it('구역·배경은 이 페이지 것만, 잠긴 배경은 못 움직임', () => {
    const zs = zoneViewNodes([{ id: 'z1', pageId: 'p1', label: 'A', x: 0, y: 0, w: 10, h: 10, color: '#000' }, { id: 'z2', pageId: 'p2', label: 'B', x: 0, y: 0, w: 10, h: 10, color: '#000' }], 'p1', 'z1');
    expect(zs.map((z) => [z.id, z.selected])).toEqual([['zone:z1', true]]);
    const [bg] = bgViewNodes({ image: 'x', x: 0, y: 0, w: 100, h: 50, opacity: 1, locked: true }, 'p1', true);
    expect([bg.draggable, bg.selected, bg.zIndex]).toEqual([false, false, -10]);
  });

  it('범례: 쓰인 신호만', () => {
    expect(usedSignalsOf([mon], []).map((s) => s.id)).toEqual(['HDMI', 'DP']);
  });

  it('노드 변경 나누기: 구역 이동은 구역 상태로, 장비 변경만 장비 쪽으로', () => {
    let zones = [{ id: 'z1', pageId: 'p1', label: 'A', x: 0, y: 0, w: 10, h: 10, color: '#000' }];
    const passed: unknown[] = [];
    const set = <T,>(get: () => T, put: (v: T) => void) => (u: T | ((v: T) => T)) => put(typeof u === 'function' ? (u as (v: T) => T)(get()) : u);
    const noop = () => {};
    const h = makeNodesChangeHandler(
      { setStubSizes: noop, setZones: set(() => zones, (v) => (zones = v)), setZoneSel: noop, setNotes: noop, setNoteSel: noop, setPages: noop, setBgSel: noop },
      (c) => passed.push(...c),
    );
    h([{ type: 'position', id: 'zone:z1', position: { x: 12.4, y: 7.6 } }, { type: 'select', id: 'pc', selected: true }]);
    expect([zones[0].x, zones[0].y]).toEqual([12, 8]);
    expect(passed).toEqual([{ type: 'select', id: 'pc', selected: true }]);
  });
});
