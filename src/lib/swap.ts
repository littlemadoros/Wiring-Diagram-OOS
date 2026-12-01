/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright (c) 2026 TheFineSoft
 */
/**
 * 장비 교체: 모델(포트 구성)을 바꾸면서 기존 케이블을 최대한 유지.
 * 1) 같은 방향 + 같은 이름의 포트로 연결
 * 2) 없으면 같은 방향 + 같은 신호의 n번째 포트로 연결
 * 3) 그래도 없으면 케이블 해제
 */
import type { DeviceTemplate } from '../templates';
import type { CableEdge, DeviceNode, Port } from '../types';

const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

export function mapPorts(oldPorts: Port[], newPorts: Port[]) {
  const map = new Map<string, string>();
  const used = new Set<string>();
  // 1) 이름 일치
  for (const o of oldPorts) {
    const n = newPorts.find((p) => !used.has(p.id) && p.dir === o.dir && norm(p.name) === norm(o.name));
    if (n) {
      map.set(o.id, n.id);
      used.add(n.id);
    }
  }
  // 2) 같은 방향·신호의 순서
  for (const o of oldPorts) {
    if (map.has(o.id)) continue;
    const ord = oldPorts.filter((p) => p.dir === o.dir && p.signal === o.signal).indexOf(o);
    const candidates = newPorts.filter((p) => p.dir === o.dir && p.signal === o.signal);
    const n = candidates.at(ord);
    if (n && !used.has(n.id)) {
      map.set(o.id, n.id);
      used.add(n.id);
    }
  }
  return map;
}

/** 장비의 포트가 바뀔 때 케이블을 새 포트로 옮김 (짝이 없으면 해제) */
export function remapEdges(nodeId: string, oldPorts: Port[], newPorts: Port[], edges: CableEdge[]) {
  const map = mapPorts(oldPorts, newPorts);
  let kept = 0;
  let dropped = 0;
  const next: CableEdge[] = [];
  for (const e of edges) {
    if (e.source !== nodeId && e.target !== nodeId) {
      next.push(e);
      continue;
    }
    const sourceHandle = e.source === nodeId ? map.get(e.sourceHandle ?? '') : e.sourceHandle;
    const targetHandle = e.target === nodeId ? map.get(e.targetHandle ?? '') : e.targetHandle;
    if (!sourceHandle || !targetHandle) {
      dropped += 1;
      continue;
    }
    kept += 1;
    const srcPort = e.source === nodeId ? newPorts.find((p) => p.id === sourceHandle) : undefined;
    next.push({ ...e, sourceHandle, targetHandle, data: { ...e.data!, signal: srcPort?.signal ?? e.data!.signal } });
  }
  return { edges: next, kept, dropped };
}

export function swapDevice(node: DeviceNode, tpl: DeviceTemplate, edges: CableEdge[]) {
  const newPorts = structuredClone(tpl.defaults.ports);
  const map = mapPorts(node.data.ports, newPorts);
  let kept = 0;
  let dropped = 0;
  const nextEdges: CableEdge[] = [];
  for (const e of edges) {
    if (e.source !== node.id && e.target !== node.id) {
      nextEdges.push(e);
      continue;
    }
    const sourceHandle = e.source === node.id ? map.get(e.sourceHandle ?? '') : e.sourceHandle;
    const targetHandle = e.target === node.id ? map.get(e.targetHandle ?? '') : e.targetHandle;
    if (!sourceHandle || !targetHandle) {
      dropped += 1;
      continue;
    }
    kept += 1;
    const srcPort = e.source === node.id ? newPorts.find((p) => p.id === sourceHandle) : undefined;
    nextEdges.push({ ...e, sourceHandle, targetHandle, data: { ...e.data!, signal: srcPort?.signal ?? e.data!.signal } });
  }
  const nextNode: DeviceNode = {
    ...node,
    data: { ...node.data, ...(tpl.defaults.spec ? structuredClone(tpl.defaults) : {}), name: node.data.name, spec: tpl.defaults.spec ? structuredClone(tpl.defaults.spec) : undefined, model: tpl.defaults.model, category: tpl.defaults.category, ports: newPorts, passthrough: !!tpl.defaults.passthrough, panel: structuredClone(tpl.defaults.panel), panelView: !!tpl.defaults.panel && !!tpl.defaults.panelView },
  };
  return { node: nextNode, edges: nextEdges, kept, dropped };
}
